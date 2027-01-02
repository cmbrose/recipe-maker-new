'use strict';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createHash } = require('node:crypto');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CosmosClient } = require('@azure/cosmos');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ManagedIdentityCredential } = require('@azure/identity');

const names = ['Recipe', 'Menu', 'AllowedUser', 'Tag'];
const systemFields = ['_rid', '_self', '_etag', '_attachments', '_ts'];
const checksum = text => createHash('sha256').update(text).digest('hex');
function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalize(value[key])]));
  return value;
}
async function snapshot(db, name) {
  const { resources } = await db.container(name).items.query('SELECT * FROM c').fetchAll();
  for (const doc of resources) for (const key of systemFields) delete doc[key];
  resources.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if (resources.some((doc, index) => typeof doc.id !== 'string' || !/^[a-f0-9]{24}$/.test(doc.id) || (index && doc.id === resources[index - 1].id))) {
    throw new Error('Invalid or duplicate document ID');
  }
  return { content: `${JSON.stringify(canonicalize(resources))}\n`, count: resources.length };
}
async function upload(base, name, content, token) {
  const url = `${base}/${name}`;
  const headers = { authorization: `Bearer ${token}`, 'x-ms-version': '2023-11-03' };
  const written = await fetch(url, { method: 'PUT', headers: { ...headers, 'x-ms-blob-type': 'BlockBlob', 'if-none-match': '*', 'content-type': 'application/json' }, body: content, signal: AbortSignal.timeout(60000) });
  if (!written.ok) throw new Error(`Blob upload failed: ${written.status}`);
  const read = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
  if (!read.ok || await read.text() !== content) throw new Error('Backup readback failed');
}
async function main() {
  const endpoint = process.env.COSMOS_NOSQL_ENDPOINT || '';
  const database = process.env.COSMOS_NOSQL_DATABASE || '';
  const storage = process.env.BACKUP_STORAGE_ACCOUNT || '';
  const blobContainer = process.env.BACKUP_STORAGE_CONTAINER || '';
  if (!/^https:\/\/[a-z0-9-]+\.documents\.azure\.com(?::443)?\/?$/.test(endpoint) ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(database) ||
      !/^[a-z0-9]{3,24}$/.test(storage) || !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(blobContainer)) {
    throw new Error('Invalid backup configuration');
  }
  const credential = new ManagedIdentityCredential(process.env.AZURE_CLIENT_ID || undefined);
  const token = await credential.getToken('https://storage.azure.com/.default');
  if (!token?.token) throw new Error('Storage identity token missing');
  const db = new CosmosClient({ endpoint, aadCredentials: credential }).database(database);
  const prefix = new Date().toISOString().replace(/[:.]/g, '-');
  const base = `https://${storage}.blob.core.windows.net/${blobContainer}/${prefix}`;
  const manifest = { format: 'recipe-nosql-json-v1', database, createdAt: new Date().toISOString(), collections: {} };
  const snapshots = {};
  for (const name of names) {
    const result = await snapshot(db, name);
    snapshots[name] = result.content;
    manifest.collections[name] = { count: result.count, sha256: checksum(result.content) };
    await upload(base, `${name}.json`, result.content, token.token);
  }
  for (const name of names) {
    if ((await snapshot(db, name)).content !== snapshots[name]) throw new Error('Source changed during backup');
  }
  await upload(base, 'manifest.json', `${JSON.stringify(manifest, null, 2)}\n`, token.token);
  process.stdout.write(`Verified NoSQL backup ${prefix}: ${names.map(name => `${name}=${manifest.collections[name].count}`).join(', ')}. Not an atomic snapshot.\n`);
}
if (require.main === module) main().catch(() => { console.error('NoSQL backup failed; sensitive details suppressed'); process.exitCode = 1; });
module.exports = { canonicalize, checksum, snapshot, upload, names };
