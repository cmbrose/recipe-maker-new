'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const sql = require('mssql');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { BSON } = require('mongodb');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { checksum, putAndVerify, token } = require('./backup-cosmos');

const tables = {
  Recipe: '[app].[Recipe]',
  Menu: '[app].[Menu]',
  AllowedUser: '[app].[AllowedUser]',
};

function serializeRows(rows) {
  const seen = new Set();
  const records = rows.map(row => {
    if (typeof row.id !== 'string' || !/^[0-9a-f]{24}$/.test(row.id) ||
        typeof row.document !== 'string' || seen.has(row.id)) {
      throw new Error('Invalid or duplicate SQL document ID');
    }
    const doc = BSON.EJSON.parse(row.document, { relaxed: false });
    if (!doc || doc._id?._bsontype !== 'ObjectId' || doc._id.toHexString() !== row.id) {
      throw new Error('SQL document ID mismatch');
    }
    seen.add(row.id);
    return { id: row.id, document: row.document };
  });
  records.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return `${JSON.stringify(records)}\n`;
}

async function readSqlSnapshot(pool) {
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SNAPSHOT);
  try {
    const collections = {};
    for (const name of Object.keys(tables)) {
      const result = await new sql.Request(transaction).query(`SELECT id, document FROM ${tables[name]}`);
      const content = serializeRows(result.recordset);
      collections[name] = { content, count: result.recordset.length };
    }
    await transaction.commit();
    return collections;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function main() {
  const account = process.env.BACKUP_STORAGE_ACCOUNT || '';
  const container = process.env.BACKUP_STORAGE_CONTAINER || '';
  const server = process.env.SQL_SERVER || '';
  const database = process.env.SQL_DATABASE || '';
  if (!/^[a-z0-9]{3,24}$/.test(account) ||
      !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(container) || container.includes('--')) {
    throw new Error('Backup storage account or container name is invalid');
  }
  if (!/^[a-z0-9-]+\.database\.windows\.net$/i.test(server) || !/^[a-zA-Z0-9._-]{1,128}$/.test(database)) {
    throw new Error('SQL server or database name is invalid');
  }
  const sqlToken = await token('https://database.windows.net/');
  const storageToken = await token('https://storage.azure.com/');
  const pool = await new sql.ConnectionPool({
    server, database,
    authentication: { type: 'azure-active-directory-access-token', options: { token: sqlToken } },
    options: { encrypt: true },
  }).connect();
  let collections;
  const snapshotStartedAt = new Date().toISOString();
  try {
    collections = await readSqlSnapshot(pool);
  } finally {
    await pool.close();
  }
  const snapshotCompletedAt = new Date().toISOString();
  const prefix = new Date().toISOString().replace(/[:.]/g, '-');
  const baseUrl = `https://${account}.blob.core.windows.net/${container}/${prefix}`;
  const manifest = {
    format: 'recipe-sql-ejson-v1', server, database, isolation: 'snapshot',
    snapshotStartedAt, snapshotCompletedAt, createdAt: new Date().toISOString(), collections: {},
  };
  for (const name of Object.keys(tables)) {
    const { content, count } = collections[name];
    manifest.collections[name] = { count, sha256: checksum(content) };
    await putAndVerify(baseUrl, `${name}.json`, content, storageToken);
  }
  await putAndVerify(baseUrl, 'manifest.json', `${JSON.stringify(manifest, null, 2)}\n`, storageToken);
  process.stdout.write(`Verified SQL backup ${prefix}: ${Object.keys(tables).map(name => `${name}=${manifest.collections[name].count}`).join(', ')}. Snapshot-isolated export.\n`);
}

if (require.main === module) {
  main().catch(error => {
    const safeMessage = error instanceof Error && /^(Backup storage account or container name is invalid|SQL server or database name is invalid|Managed identity configuration is missing|Managed identity token is missing|Invalid or duplicate SQL document ID|SQL document ID mismatch|(?:Managed identity token|Uploading [A-Za-z.]+|Downloading [A-Za-z.]+) failed with HTTP \d+|Uploaded [A-Za-z.]+ did not match downloaded content)$/.test(error.message)
      ? error.message
      : 'Connection or SQL backup failed; sensitive error details suppressed';
    console.error(`SQL backup failed: ${safeMessage}`);
    process.exitCode = 1;
  });
}

module.exports = { tables, serializeRows, readSqlSnapshot };
