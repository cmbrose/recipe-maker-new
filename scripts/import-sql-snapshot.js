'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { execFileSync } = require('node:child_process');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createHash } = require('node:crypto');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { BSON } = require('mongodb');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sql = require('mssql');

const tables = {
  Recipe: '[dbo].[CosmosRecipeSnapshot]',
  Menu: '[dbo].[CosmosMenuSnapshot]',
  AllowedUser: '[dbo].[CosmosAllowedUserSnapshot]',
};

function prepareCollection(content, expected) {
  const digest = createHash('sha256').update(content).digest('hex');
  if (!expected || digest !== expected.sha256) throw new Error('Backup checksum mismatch');
  const parsed = JSON.parse(content);
  if (!Array.isArray(parsed) || parsed.length !== expected.count ||
      JSON.stringify(parsed) !== content.trim()) {
    throw new Error('Backup collection format or count mismatch');
  }
  BSON.EJSON.parse(content, { relaxed: false });
  const seen = new Set();
  return parsed.map(doc => {
    const rawId = doc?._id;
    const id = typeof rawId === 'string' ? rawId : rawId?.$oid;
    const isObjectId = rawId && typeof rawId === 'object' && Object.keys(rawId).length === 1 &&
      typeof id === 'string' && /^[0-9a-f]{24}$/.test(id);
    if (typeof rawId !== 'string' && !isObjectId) {
      throw new Error('Backup contains an invalid or duplicate document ID');
    }
    const key = Buffer.from(JSON.stringify(rawId), 'utf8');
    const keyHex = key.toString('hex');
    if (key.length === 0 || key.length > 900 || seen.has(keyHex)) {
      throw new Error('Backup contains an invalid or duplicate document ID');
    }
    seen.add(keyHex);
    return { id, key, keyHex, document: JSON.stringify(doc), data: doc };
  });
}

function azureToken(resource) {
  return execFileSync('az', [
    'account', 'get-access-token', '--resource', resource, '--query', 'accessToken', '-o', 'tsv',
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function countMissingRecipeReferences(recipes, menus) {
  const recipeIds = new Set(recipes.map(record => record.id));
  const legacyIds = new Map();
  for (const recipe of recipes) {
    const legacy = BSON.EJSON.parse(recipe.document, { relaxed: false }).legacyId;
    if (legacy !== undefined && legacy !== null) {
      const key = String(legacy);
      legacyIds.set(key, (legacyIds.get(key) || 0) + 1);
    }
  }
  const counts = { direct: 0, legacy: 0, ambiguous: 0, unresolved: 0 };
  for (const { data } of menus) {
    if (!Array.isArray(data.recipeIds) || data.recipeIds.some(id => typeof id !== 'string')) {
      throw new Error('Backup contains invalid menu recipe references');
    }
    for (const id of data.recipeIds) {
      if (recipeIds.has(id)) counts.direct++;
      else if (legacyIds.get(id) === 1) counts.legacy++;
      else if ((legacyIds.get(id) || 0) > 1) counts.ambiguous++;
      else counts.unresolved++;
    }
  }
  return counts;
}

function excludeLegacyDuplicateMenus(recipes, menus) {
  const legacyIds = new Map();
  for (const recipe of recipes) {
    const legacy = BSON.EJSON.parse(recipe.document, { relaxed: false }).legacyId;
    if (legacy !== undefined && legacy !== null) {
      const key = String(legacy);
      if (legacyIds.has(key)) legacyIds.set(key, null);
      else legacyIds.set(key, recipe.id);
    }
  }
  const excluded = menus.filter(menu => typeof menu.data._id === 'string');
  const retained = menus.filter(menu => typeof menu.data._id !== 'string');
  if (excluded.length !== 2 || retained.length !== 2) throw new Error('Legacy menu count does not match approval');
  const matchedMenus = new Set();
  for (const menu of excluded) {
    const matches = retained.filter(candidate => candidate.data.name === menu.data.name);
    if (matches.length !== 1 || matchedMenus.has(matches[0]) || !Array.isArray(menu.data.recipeIds) ||
        !Array.isArray(matches[0].data.recipeIds)) {
      throw new Error('Legacy menu is not an unambiguous duplicate');
    }
    matchedMenus.add(matches[0]);
    const translated = menu.data.recipeIds.map(id => typeof id === 'string' ? legacyIds.get(id) : null);
    if (translated.some(id => typeof id !== 'string') ||
        JSON.stringify(translated) !== JSON.stringify(matches[0].data.recipeIds)) {
      throw new Error('Legacy menu is not an unambiguous duplicate');
    }
  }
  const references = countMissingRecipeReferences(recipes, retained);
  if (references.direct !== 44 || references.legacy !== 0 || references.ambiguous !== 0 || references.unresolved !== 0) {
    throw new Error('Retained menu references do not match approval');
  }
  return { retained, excluded, references };
}

async function download(baseUrl, name, token) {
  const response = await fetch(`${baseUrl}/${encodeURIComponent(name)}`, {
    headers: { authorization: `Bearer ${token}`, 'x-ms-version': '2023-11-03' },
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`Backup download failed with HTTP ${response.status}`);
  return response.text();
}

async function main() {
  const prefix = process.env.BACKUP_PREFIX || '';
  if (!/^(?:initial-\d{8}|\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)$/.test(prefix)) {
    throw new Error('BACKUP_PREFIX must identify a completed backup');
  }
  const baseUrl = `https://recipemakerbackupcentral.blob.core.windows.net/cosmos-production-backups/${prefix}`;
  const storageToken = azureToken('https://storage.azure.com/');
  if (!storageToken) throw new Error('Storage access token unavailable');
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
      const existing = await new sql.Request(transaction).query(
        "SELECT COUNT(*) AS count FROM sys.tables WHERE is_ms_shipped = 0"
      );
      if (existing.recordset[0].count !== 0) throw new Error('Target SQL database is not empty');
      for (const name of Object.keys(tables)) {
        await new sql.Request(transaction).query(
          `CREATE TABLE ${tables[name]} (id_key varbinary(900) NOT NULL PRIMARY KEY, document nvarchar(max) NOT NULL CHECK (ISJSON(document) = 1))`
        );
        for (const record of records[name]) {
          await new sql.Request(transaction)
            .input('id', sql.VarBinary(900), record.key)
            .input('document', sql.NVarChar(sql.MAX), record.document)
            .query(`INSERT INTO ${tables[name]} (id_key, document) VALUES (@id, @document)`);
        }
        const result = await new sql.Request(transaction).query(`SELECT id_key, document FROM ${tables[name]}`);
        const expected = new Map(records[name].map(record => [record.keyHex, record.document]));
        if (result.recordset.length !== records[name].length ||
            result.recordset.some(row => expected.get(row.id_key.toString('hex')) !== row.document)) {
          throw new Error('SQL verification failed');
        }
      }
      await new sql.Request(transaction)
        .input('prefix', sql.NVarChar(100), prefix)
        .input('excluded', sql.Int, excluded.length)
        .query('CREATE TABLE [dbo].[CosmosSnapshotMetadata] (backup_prefix nvarchar(100) NOT NULL, missing_recipe_references int NOT NULL, excluded_legacy_menus int NOT NULL); INSERT INTO [dbo].[CosmosSnapshotMetadata] (backup_prefix, missing_recipe_references, excluded_legacy_menus) VALUES (@prefix, 0, @excluded)');
      await transaction.commit();
      process.stdout.write(`Imported and verified ${Object.keys(tables).map(name => `${name}=${records[name].length}`).join(', ')} into SQL snapshot tables; excluded ${excluded.length} verified legacy duplicates. Menu references: ${references.direct} direct, ${references.unresolved} unresolved.\n`);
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
    const safeMessage = error instanceof Error && /^(BACKUP_PREFIX must identify a completed backup|Backup checksum mismatch|Backup collection format or count mismatch|Backup contains an invalid or duplicate document ID|Backup contains invalid menu recipe references|Legacy menu count does not match approval|Legacy menu is not an unambiguous duplicate|Retained menu references do not match approval|Unsupported backup manifest|Storage access token unavailable|SQL access token unavailable|Target SQL database is not empty|SQL verification failed|Backup download failed with HTTP \d+)$/.test(error.message)
      ? error.message
      : 'Connection or import operation failed; sensitive error details suppressed';
    console.error(`SQL snapshot import failed: ${safeMessage}`);
    process.exitCode = 1;
  });
}

module.exports = { prepareCollection, countMissingRecipeReferences, excludeLegacyDuplicateMenus, azureToken, download, tables };
