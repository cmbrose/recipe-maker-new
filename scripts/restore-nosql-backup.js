'use strict';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { execFileSync } = require('node:child_process');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { isDeepStrictEqual } = require('node:util');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CosmosClient } = require('@azure/cosmos');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AzureCliCredential } = require('@azure/identity');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { checksum } = require('./backup-nosql');

const names = ['Recipe', 'Menu', 'AllowedUser'];
const system = ['_rid', '_self', '_etag', '_attachments', '_ts'];

function verifyBackup(content, expected) {
  if (!expected || checksum(content) !== expected.sha256) throw new Error('Backup checksum mismatch');
  const rows = JSON.parse(content);
  if (!Array.isArray(rows) || rows.length !== expected.count ||
      rows.some(row => typeof row.id !== 'string' || !/^[a-f0-9]{24}$/.test(row.id)) ||
      new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Invalid backup collection');
  return rows;
}

function validateRestore(source, target) {
  if (source !== 'recipe-maker' && !/^recipe-maker-cutover-[a-z0-9]{6,32}$/.test(source)) {
    throw new Error('Invalid backup database');
  }
  if (target !== 'recipe-maker-restore-drill' && !/^recipe-maker-restore-[a-z0-9]{6,32}$/.test(target)) {
    throw new Error('Invalid restore database');
  }
}

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--apply') throw new Error('Explicit --apply required');
  const prefix = process.env.BACKUP_PREFIX || '';
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(prefix)) throw new Error('Invalid backup prefix');
  const target = process.env.NOSQL_RESTORE_DATABASE || 'recipe-maker-restore-drill';
  validateRestore('recipe-maker', target);
  const token = execFileSync('az', ['account', 'get-access-token', '--resource', 'https://storage.azure.com/', '--query', 'accessToken', '-o', 'tsv'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const base = `https://recipemakerbackupcentral.blob.core.windows.net/nosql-production-backups/${prefix}`;
  async function download(file) {
    const response = await fetch(`${base}/${file}`, { headers: { authorization: `Bearer ${token}`, 'x-ms-version': '2023-11-03' }, signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error('Backup download failed');
    return response.text();
  }
  const manifest = JSON.parse(await download('manifest.json'));
  if (manifest.format !== 'recipe-nosql-json-v1') throw new Error('Invalid backup manifest');
  validateRestore(manifest.database, target);
  const records = {};
  for (const name of names) records[name] = verifyBackup(await download(`${name}.json`), manifest.collections?.[name]);
  const client = new CosmosClient({ endpoint: 'https://recipe-maker-nosql-prod.documents.azure.com:443/', aadCredentials: new AzureCliCredential() });
  const db = client.database(target);
  for (const name of names) {
    const result = await db.container(name).items.query('SELECT VALUE COUNT(1) FROM c').fetchAll();
    if (result.resources[0] !== 0) throw new Error('Restore target is not empty');
  }
  for (const name of names) {
    for (const doc of records[name]) {
      await db.container(name).items.create(doc);
      const { resource } = await db.container(name).item(doc.id, doc.id).read();
      if (!resource) throw new Error('Restored document missing');
      for (const key of system) delete resource[key];
      if (!isDeepStrictEqual(resource, doc)) throw new Error('Restored document mismatch');
    }
    const result = await db.container(name).items.query('SELECT VALUE COUNT(1) FROM c').fetchAll();
    if (result.resources[0] !== records[name].length) throw new Error('Restore count mismatch');
    process.stdout.write(`${name}: restored and compared ${records[name].length} documents\n`);
  }
}
if (require.main === module) main().catch(() => { console.error('Restore drill failed; sensitive details suppressed. Inspect target before retrying.'); process.exitCode = 1; });
module.exports = { validateRestore, verifyBackup };
