'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { execFileSync } = require('node:child_process');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createHash } = require('node:crypto');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { isDeepStrictEqual } = require('node:util');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CosmosClient } = require('@azure/cosmos');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AzureCliCredential } = require('@azure/identity');

const names = ['Recipe', 'Menu', 'AllowedUser'];
const systemFields = new Set(['_rid', '_self', '_etag', '_attachments', '_ts']);

function convertValue(value) {
  if (Array.isArray(value)) return value.map(convertValue);
  if (!value || typeof value !== 'object') return value;
  const keys = Object.keys(value);
  if (keys.length === 1 && keys[0] === '$date') {
    const raw = value.$date;
    const millis = raw && typeof raw === 'object' && typeof raw.$numberLong === 'string'
      ? Number(raw.$numberLong) : NaN;
    if (!Number.isSafeInteger(millis) || Number.isNaN(new Date(millis).valueOf())) {
      throw new Error('Invalid BSON date');
    }
    return new Date(millis).toISOString();
  }
  if (keys.length === 1 && keys[0] === '$numberInt') {
    if (!/^-?\d+$/.test(value.$numberInt)) throw new Error('Invalid BSON integer');
    const number = Number(value.$numberInt);
    if (!Number.isInteger(number) || number < -2147483648 || number > 2147483647) {
      throw new Error('Invalid BSON integer');
    }
    return number;
  }
  if (keys.some(key => key.startsWith('$'))) throw new Error('Unsupported BSON value');
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, convertValue(child)]));
}

function prepareRecords(collections) {
  const records = {};
  const legacyMenus = [];
  for (const name of names) {
    const ids = new Set();
    records[name] = [];
    for (const raw of collections[name]) {
      if (name === 'Menu' && typeof raw._id === 'string') {
        legacyMenus.push(raw);
        continue;
      }
      const id = raw._id?.$oid;
      if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id) ||
          Object.keys(raw._id).length !== 1 || ids.has(id) || 'id' in raw ||
          Object.keys(raw).some(key => systemFields.has(key))) {
        throw new Error('Invalid source document ID or reserved field');
      }
      ids.add(id);
      const { _id, ...fields } = raw;
      records[name].push({ id, ...convertValue(fields) });
    }
  }
  if (legacyMenus.length !== 2) throw new Error('Unexpected legacy menus');
  const byLegacy = new Map();
  for (const recipe of records.Recipe) {
    if (recipe.legacyId === undefined || recipe.legacyId === null) continue;
    const key = String(recipe.legacyId);
    byLegacy.set(key, byLegacy.has(key) ? null : recipe.id);
  }
  const matched = new Set();
  for (const legacy of legacyMenus) {
    const match = records.Menu.filter(menu => menu.name === legacy.name);
    if (match.length !== 1 || matched.has(match[0].id) || !Array.isArray(legacy.recipeIds)) {
      throw new Error('Legacy menu is not an unambiguous duplicate');
    }
    const translated = legacy.recipeIds.map(id => byLegacy.get(id));
    if (translated.some(id => typeof id !== 'string') || !isDeepStrictEqual(translated, match[0].recipeIds)) {
      throw new Error('Legacy menu is not an unambiguous duplicate');
    }
    matched.add(match[0].id);
  }
  const recipeIds = new Set(records.Recipe.map(recipe => recipe.id));
  for (const menu of records.Menu) {
    if (!Array.isArray(menu.recipeIds) || menu.recipeIds.some(id => !recipeIds.has(id))) {
      throw new Error('Menu references a missing recipe');
    }
  }
  return records;
}

function withoutSystemFields(document) {
  return Object.fromEntries(Object.entries(document).filter(([key]) => !systemFields.has(key)));
}

function pendingRecords(expected, existing) {
  const source = new Map(expected.map(doc => [doc.id, doc]));
  const seen = new Set();
  for (const raw of existing) {
    const doc = withoutSystemFields(raw);
    if (seen.has(doc.id) || !source.has(doc.id) || !isDeepStrictEqual(doc, source.get(doc.id))) {
      throw new Error('Target contains unexpected or changed documents');
    }
    seen.add(doc.id);
  }
  return expected.filter(doc => !seen.has(doc.id));
}

function transient(error) {
  return [408, 429, 500, 502, 503, 504, 'ETIMEDOUT', 'ECONNRESET', 'EPIPE'].includes(error?.code);
}

async function insertVerified(container, doc) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      try {
        await container.items.create(doc);
      } catch (error) {
        if (error?.code !== 409) throw error;
      }
      const { resource } = await container.item(doc.id, doc.id).read();
      if (!resource || !isDeepStrictEqual(withoutSystemFields(resource), doc)) {
        throw new Error('NoSQL readback mismatch');
      }
      return;
    } catch (error) {
      if (!transient(error) || attempt === 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--apply') throw new Error('Explicit --apply required');
  const prefix = process.env.BACKUP_PREFIX || '';
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(prefix)) throw new Error('Invalid backup prefix');
  const target = process.env.NOSQL_TARGET_DATABASE || '';
  if (target !== 'recipe-maker' && !/^recipe-maker-cutover-[a-z0-9]{6,32}$/.test(target)) {
    throw new Error('Invalid NoSQL target database');
  }
  const token = execFileSync('az', ['account', 'get-access-token', '--resource', 'https://storage.azure.com/', '--query', 'accessToken', '-o', 'tsv'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const base = `https://recipemakerbackupcentral.blob.core.windows.net/cosmos-production-backups/${prefix}`;
  async function download(file) {
    const response = await fetch(`${base}/${file}`, { headers: { authorization: `Bearer ${token}`, 'x-ms-version': '2023-11-03' }, signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error('Backup download failed');
    return response.text();
  }
  const manifest = JSON.parse(await download('manifest.json'));
  if (manifest.format !== 'canonical-ejson' || manifest.database !== 'recipe-maker') throw new Error('Invalid backup manifest');
  const collections = {};
  for (const name of names) {
    const text = await download(`${name}.ejson`);
    const entry = manifest.collections?.[name];
    if (!entry || createHash('sha256').update(text).digest('hex') !== entry.sha256) throw new Error('Backup checksum mismatch');
    collections[name] = JSON.parse(text);
    if (!Array.isArray(collections[name]) || collections[name].length !== entry.count) throw new Error('Backup count mismatch');
  }
  const records = prepareRecords(collections);
  const client = new CosmosClient({ endpoint: 'https://recipe-maker-nosql-prod.documents.azure.com:443/', aadCredentials: new AzureCliCredential() });
  const db = client.database(target);
  const pending = {};
  for (const name of names) {
    const result = await db.container(name).items.query('SELECT * FROM c').fetchAll();
    pending[name] = pendingRecords(records[name], result.resources);
  }
  for (const name of names) {
    for (const doc of pending[name]) {
      await insertVerified(db.container(name), doc);
    }
    const { resources } = await db.container(name).items.query('SELECT * FROM c').fetchAll();
    if (pendingRecords(records[name], resources).length) throw new Error('NoSQL final comparison missing documents');
    process.stdout.write(`${name}: imported and verified ${records[name].length} into ${target}\n`);
  }
}

if (require.main === module) {
  main().catch(error => {
    const code = error && (typeof error.code === 'number' || ['ETIMEDOUT', 'ECONNRESET', 'EPIPE'].includes(error.code))
      ? ` (code ${error.code})` : '';
    console.error(`NoSQL import failed${code}; sensitive details suppressed. Inspect target before retrying.`);
    process.exitCode = 1;
  });
}

module.exports = { convertValue, prepareRecords, pendingRecords, insertVerified };
