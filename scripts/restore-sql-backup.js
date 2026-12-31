'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const sql = require('mssql');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { BSON } = require('mongodb');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { checksum } = require('./backup-cosmos');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { tables, serializeRows } = require('./backup-sql');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { azureToken, download } = require('./import-sql-snapshot');

function prepareBackupCollection(content, expected) {
  if (!expected || checksum(content) !== expected.sha256) throw new Error('Backup checksum mismatch');
  const rows = JSON.parse(content);
  if (!Array.isArray(rows) || rows.length !== expected.count || serializeRows(rows) !== content) {
    throw new Error('Backup collection format or count mismatch');
  }
  return rows;
}

function countMissingReferences(records) {
  const ids = new Set(records.Recipe.map(row => row.id));
  let missing = 0;
  for (const row of records.Menu) {
    const menu = BSON.EJSON.parse(row.document, { relaxed: false });
    if (!Array.isArray(menu.recipeIds) || menu.recipeIds.some(id => typeof id !== 'string')) {
      throw new Error('Backup contains invalid menu references');
    }
    for (const id of menu.recipeIds) if (!ids.has(id)) missing++;
  }
  return missing;
}

function validateRestoreTarget(server, database) {
  if (!/^[a-z0-9-]+\.database\.windows\.net$/i.test(server) ||
      !/^recipe-maker-restore-[a-z0-9]{6,32}$/.test(database)) {
    throw new Error('Restore target must be an explicitly named isolated restore database');
  }
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--apply') throw new Error('Explicit --apply is required');
  const account = process.env.BACKUP_STORAGE_ACCOUNT || '';
  const container = process.env.BACKUP_STORAGE_CONTAINER || '';
  const prefix = process.env.BACKUP_PREFIX || '';
  const server = process.env.SQL_RESTORE_SERVER || '';
  const database = process.env.SQL_RESTORE_DATABASE || '';
  if (!/^[a-z0-9]{3,24}$/.test(account) ||
      !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(container) || container.includes('--')) {
    throw new Error('Backup storage account or container name is invalid');
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(prefix)) {
    throw new Error('BACKUP_PREFIX must identify a completed SQL backup');
  }
  validateRestoreTarget(server, database);
  const storageToken = azureToken('https://storage.azure.com/');
  if (!storageToken) throw new Error('Storage access token unavailable');
  const baseUrl = `https://${account}.blob.core.windows.net/${container}/${prefix}`;
  const manifest = JSON.parse(await download(baseUrl, 'manifest.json', storageToken));
  if (manifest.format !== 'recipe-sql-ejson-v1' || manifest.isolation !== 'snapshot' ||
      typeof manifest.database !== 'string' || manifest.database.toLowerCase() === database.toLowerCase()) {
    throw new Error('Unsupported or unsafe backup manifest');
  }
  const records = {};
  const contents = {};
  for (const name of Object.keys(tables)) {
    contents[name] = await download(baseUrl, `${name}.json`, storageToken);
    records[name] = prepareBackupCollection(contents[name], manifest.collections?.[name]);
  }
  const missing = countMissingReferences(records);
  const sqlToken = azureToken('https://database.windows.net/');
  if (!sqlToken) throw new Error('SQL access token unavailable');
  const pool = await new sql.ConnectionPool({
    server, database,
    authentication: { type: 'azure-active-directory-access-token', options: { token: sqlToken } },
    options: { encrypt: true },
  }).connect();
  try {
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const state = await new sql.Request(transaction).query(
        "SELECT DB_NAME() AS name, HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CONTROL') AS can_inspect, (SELECT COUNT(*) FROM sys.objects WHERE is_ms_shipped = 0) AS objects, SCHEMA_ID('app') AS app_schema"
      );
      if (state.recordset[0].name !== database || state.recordset[0].objects !== 0 ||
          state.recordset[0].app_schema !== null || state.recordset[0].can_inspect !== 1) {
        throw new Error('Restore target is not the expected empty database');
      }
      await new sql.Request(transaction).query('EXEC(\'CREATE SCHEMA [app] AUTHORIZATION [dbo]\')');
      for (const name of Object.keys(tables)) {
        await new sql.Request(transaction).query(
          `CREATE TABLE ${tables[name]} (id char(24) COLLATE Latin1_General_100_BIN2 NOT NULL PRIMARY KEY, document nvarchar(max) NOT NULL CHECK (ISJSON(document) = 1))`
        );
        for (const row of records[name]) {
          await new sql.Request(transaction)
            .input('id', sql.Char(24), row.id)
            .input('document', sql.NVarChar(sql.MAX), row.document)
            .query(`INSERT INTO ${tables[name]} (id, document) VALUES (@id, @document)`);
        }
        const restored = await new sql.Request(transaction).query(`SELECT id, document FROM ${tables[name]}`);
        if (serializeRows(restored.recordset) !== contents[name]) throw new Error('Restore content verification failed');
      }
      await transaction.commit();
      process.stdout.write(`Restored and verified SQL backup ${prefix}: ${Object.keys(tables).map(name => `${name}=${records[name].length}`).join(', ')}; ${missing} missing menu references preserved.\n`);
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
    const safeMessage = error instanceof Error && /^(Explicit --apply is required|Backup storage account or container name is invalid|BACKUP_PREFIX must identify a completed SQL backup|Restore target must be an explicitly named isolated restore database|Storage access token unavailable|SQL access token unavailable|Unsupported or unsafe backup manifest|Backup checksum mismatch|Backup collection format or count mismatch|Backup contains invalid menu references|Invalid or duplicate SQL document ID|SQL document ID mismatch|Restore target is not the expected empty database|Restore content verification failed|Backup download failed with HTTP \d+)$/.test(error.message)
      ? error.message
      : 'Connection or restore failed; sensitive error details suppressed';
    console.error(`SQL restore failed: ${safeMessage}`);
    process.exitCode = 1;
  });
}

module.exports = { prepareBackupCollection, countMissingReferences, validateRestoreTarget };
