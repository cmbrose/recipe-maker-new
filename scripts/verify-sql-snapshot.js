'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const sql = require('mssql');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { azureToken, download, excludeLegacyDuplicateMenus, prepareCollection, tables } = require('./import-sql-snapshot');

function verifyRows(rows, records) {
  const expected = new Map(records.map(record => [record.keyHex, record.document]));
  if (rows.length !== expected.size) throw new Error('SQL snapshot differs from verified backup');
  for (const row of rows) {
    if (!Buffer.isBuffer(row.id_key)) throw new Error('SQL snapshot differs from verified backup');
    const key = row.id_key.toString('hex');
    if (!expected.has(key) || expected.get(key) !== row.document) {
      throw new Error('SQL snapshot differs from verified backup');
    }
    expected.delete(key);
  }
}

async function main() {
  const prefix = process.env.BACKUP_PREFIX || '';
  if (!/^(?:initial-\d{8}|\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)$/.test(prefix)) {
    throw new Error('BACKUP_PREFIX must identify a completed backup');
  }
  const storageToken = azureToken('https://storage.azure.com/');
  if (!storageToken) throw new Error('Storage access token unavailable');
  const baseUrl = `https://recipemakerbackupcentral.blob.core.windows.net/cosmos-production-backups/${prefix}`;
  const manifest = JSON.parse(await download(baseUrl, 'manifest.json', storageToken));
  if (manifest.format !== 'canonical-ejson' || manifest.database !== 'recipe-maker') {
    throw new Error('Unsupported backup manifest');
  }
  const records = {};
  for (const name of Object.keys(tables)) {
    records[name] = prepareCollection(await download(baseUrl, `${name}.ejson`, storageToken), manifest.collections?.[name]);
  }
  const { retained, excluded, references } = excludeLegacyDuplicateMenus(records.Recipe, records.Menu);
  records.Menu = retained;

  const accessToken = azureToken('https://database.windows.net/');
  if (!accessToken) throw new Error('SQL access token unavailable');
  const pool = new sql.ConnectionPool({
    server: 'recipemaker-sql-central.database.windows.net',
    database: 'recipe-maker',
    authentication: { type: 'azure-active-directory-access-token', options: { token: accessToken } },
    options: { encrypt: true },
  });
  await pool.connect();
  try {
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const metadata = await new sql.Request(transaction).query(
        'SELECT backup_prefix, missing_recipe_references, excluded_legacy_menus FROM [dbo].[CosmosSnapshotMetadata]'
      );
      if (metadata.recordset.length !== 1 || metadata.recordset[0].backup_prefix !== prefix ||
          metadata.recordset[0].missing_recipe_references !== 0 ||
          metadata.recordset[0].excluded_legacy_menus !== excluded.length) {
        throw new Error('SQL snapshot metadata differs from verified backup');
      }
      for (const name of Object.keys(tables)) {
        const result = await new sql.Request(transaction).query(`SELECT id_key, document FROM ${tables[name]}`);
        verifyRows(result.recordset, records[name]);
      }
      await transaction.commit();
      process.stdout.write(`Verified SQL snapshot against ${prefix}: ${Object.keys(tables).map(name => `${name}=${records[name].length}`).join(', ')}; ${excluded.length} approved exclusions and ${references.direct} direct recipe references.\n`);
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  } finally {
    await pool.close();
  }
}

if (require.main === module) {
  main().catch(error => {
    const safeMessage = error instanceof Error && /^(BACKUP_PREFIX must identify a completed backup|Backup checksum mismatch|Backup collection format or count mismatch|Backup contains an invalid or duplicate document ID|Backup contains invalid menu recipe references|Legacy menu count does not match approval|Legacy menu is not an unambiguous duplicate|Retained menu references do not match approval|Unsupported backup manifest|Storage access token unavailable|SQL access token unavailable|SQL snapshot differs from verified backup|SQL snapshot metadata differs from verified backup|Backup download failed with HTTP \d+)$/.test(error.message)
      ? error.message
      : 'Connection or verification operation failed; sensitive error details suppressed';
    console.error(`SQL snapshot verification failed: ${safeMessage}`);
    process.exitCode = 1;
  });
}

module.exports = { verifyRows };
