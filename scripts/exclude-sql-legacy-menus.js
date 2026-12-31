'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const sql = require('mssql');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { azureToken, download, excludeLegacyDuplicateMenus, prepareCollection, tables } = require('./import-sql-snapshot');

async function main() {
  if (process.argv[2] !== '--apply') throw new Error('Explicit --apply is required');
  const prefix = '2026-12-31T14-09-10-794Z';
  const baseUrl = `https://recipemakerbackupcentral.blob.core.windows.net/cosmos-production-backups/${prefix}`;
  const storageToken = azureToken('https://storage.azure.com/');
  const manifest = JSON.parse(await download(baseUrl, 'manifest.json', storageToken));
  if (manifest.format !== 'canonical-ejson' || manifest.database !== 'recipe-maker') throw new Error('Invalid manifest');
  const source = {};
  for (const name of Object.keys(tables)) {
    source[name] = prepareCollection(await download(baseUrl, `${name}.ejson`, storageToken), manifest.collections?.[name]);
  }
  const { retained, excluded, references } = excludeLegacyDuplicateMenus(source.Recipe, source.Menu);
  const pool = new sql.ConnectionPool({
    server: 'recipemaker-sql-central.database.windows.net',
    database: 'recipe-maker',
    authentication: { type: 'azure-active-directory-access-token', options: { token: azureToken('https://database.windows.net/') } },
    options: { encrypt: true },
  });
  await pool.connect();
  try {
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      for (const name of Object.keys(tables)) {
        const rows = await new sql.Request(transaction).query(`SELECT id_key, document FROM ${tables[name]}`);
        const expected = new Map(source[name].map(record => [record.keyHex, record.document]));
        if (rows.recordset.length !== expected.size ||
            rows.recordset.some(row => expected.get(row.id_key.toString('hex')) !== row.document)) {
          throw new Error('SQL snapshot differs from verified backup');
        }
      }
      const metadata = await new sql.Request(transaction).query(
        'SELECT backup_prefix, missing_recipe_references FROM [dbo].[CosmosSnapshotMetadata]'
      );
      if (metadata.recordset.length !== 1 || metadata.recordset[0].backup_prefix !== prefix ||
          metadata.recordset[0].missing_recipe_references !== 44) {
        throw new Error('SQL snapshot metadata differs from approved source');
      }
      for (const menu of excluded) {
        const result = await new sql.Request(transaction)
          .input('id', sql.VarBinary(900), menu.key)
          .query(`DELETE FROM ${tables.Menu} WHERE id_key = @id`);
        if (result.rowsAffected[0] !== 1) throw new Error('Expected legacy menu was not deleted');
      }
      const remaining = await new sql.Request(transaction).query(`SELECT id_key, document FROM ${tables.Menu}`);
      const expectedMenus = new Map(retained.map(record => [record.keyHex, record.document]));
      if (remaining.recordset.length !== expectedMenus.size ||
          remaining.recordset.some(row => expectedMenus.get(row.id_key.toString('hex')) !== row.document)) {
        throw new Error('Retained SQL menus do not match backup');
      }
      await new sql.Request(transaction).query(
        'ALTER TABLE [dbo].[CosmosSnapshotMetadata] ADD excluded_legacy_menus int NULL'
      );
      await new sql.Request(transaction)
        .input('excluded', sql.Int, excluded.length)
        .query('UPDATE [dbo].[CosmosSnapshotMetadata] SET excluded_legacy_menus = @excluded, missing_recipe_references = 0');
      await new sql.Request(transaction).query(
        'ALTER TABLE [dbo].[CosmosSnapshotMetadata] ALTER COLUMN excluded_legacy_menus int NOT NULL'
      );
      await transaction.commit();
      process.stdout.write(`Excluded ${excluded.length} verified duplicate menus from SQL only; retained ${retained.length} menus with ${references.direct} directly resolving recipe references.\n`);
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
    const safeMessage = error instanceof Error && /^(Explicit --apply is required|Invalid manifest|Backup checksum mismatch|Backup collection format or count mismatch|Backup contains an invalid or duplicate document ID|Backup contains invalid menu recipe references|Legacy menu count does not match approval|Legacy menu is not an unambiguous duplicate|Retained menu references do not match approval|SQL snapshot differs from verified backup|SQL snapshot metadata differs from approved source|Expected legacy menu was not deleted|Retained SQL menus do not match backup|Backup download failed with HTTP \d+)$/.test(error.message)
      ? error.message
      : 'Connection or exclusion operation failed; sensitive error details suppressed';
    console.error(`SQL legacy-menu exclusion failed: ${safeMessage}. Inspect SQL state before retrying.`);
    process.exitCode = 1;
  });
}
