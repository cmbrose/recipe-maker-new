'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { BSON } = require('mongodb');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sql = require('mssql');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { azureToken, download, excludeLegacyDuplicateMenus, prepareCollection, tables } = require('./import-sql-snapshot');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { verifyRows } = require('./verify-sql-snapshot');

const targets = {
  Recipe: '[app].[Recipe]',
  Menu: '[app].[Menu]',
  AllowedUser: '[app].[AllowedUser]',
};

function prepareApplicationRecords(rows, kind) {
  const ids = new Set();
  return rows.map(({ id_key: key, document }) => {
    const doc = BSON.EJSON.parse(document, { relaxed: false });
    if (!doc || doc._id?._bsontype !== 'ObjectId') throw new Error(`Invalid ${kind} ID`);
    const id = doc._id.toHexString();
    if (!Buffer.isBuffer(key) || !key.equals(Buffer.from(JSON.stringify({ $oid: id }))) || ids.has(id)) {
      throw new Error(`Invalid or duplicate ${kind} ID key`);
    }
    ids.add(id);
    if (!(doc.createdAt instanceof Date) || Number.isNaN(doc.createdAt.valueOf())) {
      throw new Error(`Invalid ${kind} creation date`);
    }
    if (kind === 'Recipe') {
      if (typeof doc.name !== 'string' || typeof doc.sourceKind !== 'string' ||
          !Array.isArray(doc.ingredients) || !Array.isArray(doc.directions) ||
          !Array.isArray(doc.tags) || !Array.isArray(doc.notes) ||
          !(doc.updatedAt instanceof Date) || Number.isNaN(doc.updatedAt.valueOf()) ||
          (doc.lastViewed != null && (!(doc.lastViewed instanceof Date) || Number.isNaN(doc.lastViewed.valueOf())))) {
        throw new Error('Invalid Recipe document');
      }
    } else if (kind === 'Menu') {
      if (typeof doc.name !== 'string' || !Array.isArray(doc.recipeIds) ||
          doc.recipeIds.some(id => typeof id !== 'string') ||
          !(doc.updatedAt instanceof Date) || Number.isNaN(doc.updatedAt.valueOf())) {
        throw new Error('Invalid Menu document');
      }
    } else if (kind === 'AllowedUser') {
      if (typeof doc.email !== 'string' || !doc.email) throw new Error('Invalid AllowedUser document');
    } else {
      throw new Error('Unknown collection');
    }
    return { id, document, doc };
  });
}

function validateReferences(records) {
  const recipeIds = new Set(records.Recipe.map(record => record.id));
  for (const menu of records.Menu) {
    if (menu.doc.recipeIds.some(id => !recipeIds.has(id))) {
      throw new Error('Menu references a missing recipe');
    }
  }
}

function verifyApplicationRows(rows, records) {
  const expected = new Map(records.map(({ id, document }) => [id, document]));
  if (rows.length !== expected.size) throw new Error('Application table verification failed');
  for (const row of rows) {
    if (!expected.has(row.id) || expected.get(row.id) !== row.document) {
      throw new Error('Application table verification failed');
    }
    expected.delete(row.id);
  }
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--apply') {
    throw new Error('Explicit --apply is required');
  }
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
  const backup = {};
  for (const name of Object.keys(tables)) {
    backup[name] = prepareCollection(await download(baseUrl, `${name}.ejson`, storageToken), manifest.collections?.[name]);
  }
  backup.Menu = excludeLegacyDuplicateMenus(backup.Recipe, backup.Menu).retained;
  const accessToken = azureToken('https://database.windows.net/');
  if (!accessToken) throw new Error('SQL access token unavailable');
  const pool = await new sql.ConnectionPool({
    server: 'recipemaker-sql-central.database.windows.net',
    database: 'recipe-maker',
    authentication: { type: 'azure-active-directory-access-token', options: { token: accessToken } },
    options: { encrypt: true },
  }).connect();
  try {
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const existing = await new sql.Request(transaction).query(
        "SELECT COUNT(*) AS count FROM sys.objects WHERE schema_id = SCHEMA_ID('app') AND is_ms_shipped = 0"
      );
      if (existing.recordset[0].count !== 0) throw new Error('Application schema is not empty');
      const metadata = await new sql.Request(transaction).query(
        'SELECT backup_prefix, missing_recipe_references, excluded_legacy_menus FROM dbo.CosmosSnapshotMetadata'
      );
      if (metadata.recordset.length !== 1 || metadata.recordset[0].missing_recipe_references !== 0 ||
          metadata.recordset[0].excluded_legacy_menus !== 2 ||
          metadata.recordset[0].backup_prefix !== prefix) {
        throw new Error('Unexpected snapshot metadata');
      }
      const records = {};
      for (const name of Object.keys(tables)) {
        const source = await new sql.Request(transaction).query(`SELECT id_key, document FROM ${tables[name]}`);
        verifyRows(source.recordset, backup[name]);
        records[name] = prepareApplicationRecords(source.recordset, name);
      }
      validateReferences(records);
      for (const name of Object.keys(targets)) {
        await new sql.Request(transaction).query(
          `CREATE TABLE ${targets[name]} (id char(24) COLLATE Latin1_General_100_BIN2 NOT NULL PRIMARY KEY, document nvarchar(max) NOT NULL CHECK (ISJSON(document) = 1))`
        );
        for (const record of records[name]) {
          await new sql.Request(transaction)
            .input('id', sql.Char(24), record.id)
            .input('document', sql.NVarChar(sql.MAX), record.document)
            .query(`INSERT INTO ${targets[name]} (id, document) VALUES (@id, @document)`);
        }
        const copied = await new sql.Request(transaction).query(`SELECT id, document FROM ${targets[name]}`);
        verifyApplicationRows(copied.recordset, records[name]);
      }
      await new sql.Request(transaction)
        .input('prefix', sql.NVarChar(100), metadata.recordset[0].backup_prefix)
        .query('CREATE TABLE dbo.ApplicationImportMetadata (backup_prefix nvarchar(100) NOT NULL, imported_at datetime2 NOT NULL); INSERT INTO dbo.ApplicationImportMetadata VALUES (@prefix, SYSUTCDATETIME())');
      await transaction.commit();
      process.stdout.write(`Prepared and verified SQL application tables from ${metadata.recordset[0].backup_prefix}: ${Object.keys(targets).map(name => `${name}=${records[name].length}`).join(', ')}. These tables are a static staging copy, not a cutover.\n`);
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
    const safeMessage = error instanceof Error && /^(Explicit --apply is required|BACKUP_PREFIX must identify a completed backup|Storage access token unavailable|SQL access token unavailable|Unsupported backup manifest|Backup checksum mismatch|Backup collection format or count mismatch|Backup contains an invalid or duplicate document ID|Backup contains invalid menu recipe references|Legacy menu count does not match approval|Legacy menu is not an unambiguous duplicate|Retained menu references do not match approval|Backup download failed with HTTP \d+|SQL snapshot differs from verified backup|Application schema is not empty|Unexpected snapshot metadata|Invalid (?:Recipe|Menu|AllowedUser) (?:ID|ID key|creation date|document)|Invalid or duplicate (?:Recipe|Menu|AllowedUser) ID key|Menu references a missing recipe|Application table verification failed|Unknown collection)$/.test(error.message)
      ? error.message
      : 'Connection or preparation failed; sensitive error details suppressed';
    console.error(`SQL application preparation failed: ${safeMessage}`);
    process.exitCode = 1;
  });
}

module.exports = { prepareApplicationRecords, validateReferences, verifyApplicationRows };
