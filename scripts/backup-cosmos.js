'use strict';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createHash } = require('node:crypto');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { MongoClient, BSON } = require('mongodb');

const collections = ['Recipe', 'Menu', 'AllowedUser'];

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalize(value[key])]));
  }
  return value;
}

function canonicalEjson(value) {
  return JSON.stringify(canonicalize(JSON.parse(BSON.EJSON.stringify(value, { relaxed: false }))));
}

function checksum(content) {
  return createHash('sha256').update(content).digest('hex');
}

async function snapshot(db, name) {
  const docs = await db.collection(name).find({}).toArray();
  const records = docs.map(doc => ({ id: canonicalEjson(doc._id), value: canonicalEjson(doc) }));
  records.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  for (let i = 1; i < records.length; i++) {
    if (records[i - 1].id === records[i].id) throw new Error('Duplicate document ID');
  }
  const content = `[${records.map(record => record.value).join(',')}]\n`;
  const parsed = BSON.EJSON.parse(content, { relaxed: false });
  if (canonicalEjson(parsed) !== content.trim()) throw new Error('EJSON round trip failed');
  return { content, count: records.length };
}

async function request(url, options, stage) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`${stage} failed with HTTP ${response.status}`);
  return response;
}

async function token(resource) {
  const endpoint = process.env.IDENTITY_ENDPOINT;
  const header = process.env.IDENTITY_HEADER;
  if (!endpoint || !header) throw new Error('Managed identity configuration is missing');
  const url = new URL(endpoint);
  url.searchParams.set('api-version', '2019-08-01');
  url.searchParams.set('resource', resource);
  if (process.env.AZURE_CLIENT_ID) url.searchParams.set('client_id', process.env.AZURE_CLIENT_ID);
  const response = await request(url, { headers: { 'X-IDENTITY-HEADER': header } }, 'Managed identity token');
  const body = await response.json();
  if (typeof body.access_token !== 'string' || !body.access_token) throw new Error('Managed identity token is missing');
  return body.access_token;
}

async function connectionString(resourceId) {
  const match = /^\/subscriptions\/[^/]+\/resourceGroups\/[^/]+\/providers\/Microsoft\.DocumentDB\/databaseAccounts\/([a-z0-9]+(?:-[a-z0-9]+)*)$/i.exec(resourceId);
  if (!match) {
    throw new Error('Cosmos account resource ID is invalid');
  }
  const credential = await token('https://management.azure.com/');
  const url = `https://management.azure.com${resourceId}/readonlykeys?api-version=2026-03-15`;
  const response = await request(url, {
    headers: { authorization: `Bearer ${credential}` },
  }, 'Cosmos credential retrieval');
  const body = await response.json();
  if (typeof body.primaryReadonlyMasterKey !== 'string' || !body.primaryReadonlyMasterKey) {
    const hasPrimary = Object.hasOwn(body, 'primaryReadonlyMasterKey');
    const hasSecondary = Object.hasOwn(body, 'secondaryReadonlyMasterKey');
    throw new Error(`A read-only Cosmos key was not returned (primary field: ${hasPrimary}, secondary field: ${hasSecondary})`);
  }
  const account = match[1];
  return `mongodb://${account}:${encodeURIComponent(body.primaryReadonlyMasterKey)}@${account}.mongo.cosmos.azure.com:10255/recipe-maker?tls=true&retryWrites=false&directConnection=true`;
}

async function putAndVerify(baseUrl, name, content, credential) {
  const url = `${baseUrl}/${encodeURIComponent(name)}`;
  const headers = { authorization: `Bearer ${credential}`, 'x-ms-version': '2023-11-03' };
  await request(url, {
    method: 'PUT',
    headers: { ...headers, 'x-ms-blob-type': 'BlockBlob', 'if-none-match': '*', 'content-type': 'application/json' },
    body: content,
  }, `Uploading ${name}`);
  const response = await request(url, { headers }, `Downloading ${name}`);
  const downloaded = await response.text();
  if (content !== downloaded || checksum(content) !== checksum(downloaded)) {
    throw new Error(`Uploaded ${name} did not match downloaded content`);
  }
}

async function main() {
  const resourceId = process.env.COSMOS_ACCOUNT_RESOURCE_ID || '';
  const account = process.env.BACKUP_STORAGE_ACCOUNT || '';
  const container = process.env.BACKUP_STORAGE_CONTAINER || '';
  if (!/^[a-z0-9]{3,24}$/.test(account) || !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(container) || container.includes('--')) {
    throw new Error('Backup storage account or container name is invalid');
  }
  const prefix = new Date().toISOString().replace(/[:.]/g, '-');
  const baseUrl = `https://${account}.blob.core.windows.net/${container}/${prefix}`;
  const uri = await connectionString(resourceId);
  const storageToken = await token('https://storage.azure.com/');
  const client = new MongoClient(uri, { directConnection: true, promoteValues: false });
  try {
    await client.connect();
    const db = client.db('recipe-maker');
    const manifest = { format: 'canonical-ejson', database: 'recipe-maker', createdAt: new Date().toISOString(), collections: {} };
    const snapshots = {};
    for (const name of collections) {
      const { content, count } = await snapshot(db, name);
      snapshots[name] = content;
      manifest.collections[name] = { count, sha256: checksum(content) };
      await putAndVerify(baseUrl, `${name}.ejson`, content, storageToken);
    }
    const indexes = {};
    for (const name of collections) indexes[name] = await db.collection(name).listIndexes().toArray();
    const indexContent = `${canonicalEjson(indexes)}\n`;
    await putAndVerify(baseUrl, 'indexes.ejson', indexContent, storageToken);
    manifest.indexesSha256 = checksum(indexContent);
    for (const name of collections) {
      const current = await snapshot(db, name);
      if (current.content !== snapshots[name]) throw new Error(`${name} changed during backup; retry later`);
    }
    await putAndVerify(baseUrl, 'manifest.json', `${JSON.stringify(manifest, null, 2)}\n`, storageToken);
    process.stdout.write(`Verified backup ${prefix}: ${collections.map(name => `${name}=${manifest.collections[name].count}`).join(', ')}. Not an atomic snapshot.\n`);
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().catch(error => {
    const safeMessage = error instanceof Error && /^(Cosmos account resource ID is invalid|Backup storage account or container name is invalid|Managed identity configuration is missing|Managed identity token is missing|A read-only Cosmos key was not returned \(primary field: (?:true|false), secondary field: (?:true|false)\)|EJSON round trip failed|Duplicate document ID|(?:Recipe|Menu|AllowedUser) changed during backup; retry later|(?:Managed identity token|Cosmos credential retrieval|Uploading [A-Za-z.]+|Downloading [A-Za-z.]+) failed with HTTP \d+|Uploaded [A-Za-z.]+ did not match downloaded content)$/.test(error.message)
      ? error.message
      : 'Connection or backup operation failed; sensitive error details suppressed';
    console.error(`Backup failed: ${safeMessage}`);
    process.exitCode = 1;
  });
}

module.exports = { canonicalEjson, checksum, snapshot, putAndVerify, token, connectionString };
