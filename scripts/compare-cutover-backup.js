'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { isDeepStrictEqual } = require('node:util');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sql = require('mssql');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { azureToken, download, excludeLegacyDuplicateMenus, prepareCollection } = require('./import-sql-snapshot');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { prepareApplicationRecords, validateReferences } = require('./prepare-sql-application');

const names = ['Recipe', 'Menu', 'AllowedUser'];

function compareRows(source, target) {
  const expected = new Map(source.map(row => [row.id, JSON.parse(row.document)]));
  if (expected.size !== source.length) throw new Error('Duplicate source ID');
  let changed = 0;
  let extra = 0;
  for (const row of target) {
    if (!expected.has(row.id)) {
      extra++;
    } else {
      if (!isDeepStrictEqual(expected.get(row.id), JSON.parse(row.document))) changed++;
      expected.delete(row.id);
    }
  }
  return { changed, extra, missing: expected.size };
}

async function main() {
  const prefix = process.env.BACKUP_PREFIX || '';
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(prefix)) {
    throw new Error('BACKUP_PREFIX must identify a completed backup');
  }
  const base = `https://recipemakerbackupcentral.blob.core.windows.net/cosmos-production-backups/${prefix}`;
  const storageToken = azureToken('https://storage.azure.com/');
  const manifest = JSON.parse(await download(base, 'manifest.json', storageToken));
  if (manifest.format !== 'canonical-ejson' || manifest.database !== 'recipe-maker') {
    throw new Error('Unsupported backup manifest');
  }
  const backup = {};
  for (const name of names) {
    backup[name] = prepareCollection(await download(base, `${name}.ejson`, storageToken), manifest.collections?.[name]);
  }
  backup.Menu = excludeLegacyDuplicateMenus(backup.Recipe, backup.Menu).retained;
  const records = {};
  for (const name of names) {
    records[name] = prepareApplicationRecords(
      backup[name].map(row => ({ id_key: row.key, document: row.document })), name
    );
  }
  validateReferences(records);

  const pool = await new sql.ConnectionPool({
    server: 'recipemaker-sql-central.database.windows.net',
    database: 'recipe-maker',
    authentication: { type: 'azure-active-directory-access-token', options: { token: azureToken('https://database.windows.net/') } },
    options: { encrypt: true },
    connectionTimeout: 30000,
  }).connect();
  try {
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SNAPSHOT);
    try {
      let differs = false;
      for (const name of names) {
        const rows = await new sql.Request(transaction).query(`SELECT id, document FROM [app].[${name}]`);
        const result = compareRows(records[name], rows.recordset);
        process.stdout.write(`${name}: source=${records[name].length}, target=${rows.recordset.length}, changed=${result.changed}, missing=${result.missing}, extra=${result.extra}\n`);
        if (result.changed || result.missing || result.extra) differs = true;
      }
      if (differs) throw new Error('SQL differs from backup; do not cut over');
      await transaction.commit();
      process.stdout.write(`All SQL application documents match backup ${prefix}.\n`);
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
    const safe = error instanceof Error && /^(BACKUP_PREFIX must identify a completed backup|Unsupported backup manifest|SQL differs from backup; do not cut over|Duplicate source ID)$/.test(error.message)
      ? error.message
      : 'Backup validation or SQL comparison failed; sensitive details suppressed';
    console.error(safe);
    process.exitCode = 1;
  });
}

module.exports = { compareRows };
