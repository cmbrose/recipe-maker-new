import sql from 'mssql';
import { BSON, ObjectId, type Document } from 'mongodb';

type Collection = 'Recipe' | 'Menu' | 'AllowedUser';
type StoredDocument = Document & { _id: ObjectId };
const tableNames: Record<Collection, string> = {
  Recipe: '[app].[Recipe]',
  Menu: '[app].[Menu]',
  AllowedUser: '[app].[AllowedUser]',
};

let poolPromise: Promise<sql.ConnectionPool> | undefined;

export function sqlConfiguration(): sql.config {
  const server = process.env.SQL_SERVER;
  const database = process.env.SQL_DATABASE;
  if (!server || !database) throw new Error('SQL_SERVER and SQL_DATABASE must be configured');
  const mode = process.env.SQL_IDENTITY_MODE || 'managed';
  if (mode !== 'managed' && mode !== 'developer') throw new Error('Invalid SQL_IDENTITY_MODE');
  return {
    server,
    database,
    authentication: mode === 'managed'
      ? { type: 'azure-active-directory-msi-app-service', options: {} }
      : { type: 'azure-active-directory-default', options: {} },
    options: { encrypt: true, trustServerCertificate: false },
    pool: { min: 0, max: 3, idleTimeoutMillis: 10000 },
    connectionTimeout: 30000,
    requestTimeout: 30000,
  };
}

async function getPool(): Promise<sql.ConnectionPool> {
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(sqlConfiguration());
    pool.on('error', () => console.error('SQL connection pool error'));
    const pending = pool.connect();
    poolPromise = pending;
    pending.catch(() => {
      if (poolPromise === pending) poolPromise = undefined;
    });
  }
  return poolPromise;
}

function idKey(id: string): string {
  if (!/^[0-9a-f]{24}$/i.test(id)) throw new Error('Invalid document ID');
  return id.toLowerCase();
}

export function decodeDocument(id: string, value: string): StoredDocument {
  const parsed: unknown = BSON.EJSON.parse(value, { relaxed: false });
  if (!parsed || typeof parsed !== 'object' || !('_id' in parsed) ||
      !(parsed._id instanceof ObjectId) || parsed._id.toHexString() !== idKey(id)) {
    throw new Error('SQL document ID mismatch');
  }
  return parsed as StoredDocument;
}

function encodeDocument(id: string, doc: StoredDocument): string {
  if (!(doc._id instanceof ObjectId) || doc._id.toHexString() !== idKey(id)) {
    throw new Error('SQL document ID mismatch');
  }
  return BSON.EJSON.stringify(doc, { relaxed: false });
}

interface DocumentRow {
  id: string;
  document: string;
}

export async function listSqlDocuments(collection: Collection): Promise<StoredDocument[]> {
  const result = await (await getPool()).request()
    .query<DocumentRow>(`SELECT id, document FROM ${tableNames[collection]}`);
  return result.recordset.map(row => decodeDocument(row.id, row.document));
}

export async function checkSqlHealth(): Promise<void> {
  await (await getPool()).request().query('SELECT TOP (1) id FROM [app].[Recipe]');
}

export async function getSqlDocument(collection: Collection, id: string): Promise<StoredDocument | null> {
  const result = await (await getPool()).request().input('id', sql.Char(24), idKey(id))
    .query<DocumentRow>(`SELECT id, document FROM ${tableNames[collection]} WHERE id = @id`);
  return result.recordset.length ? decodeDocument(result.recordset[0].id, result.recordset[0].document) : null;
}

export async function insertSqlDocument(collection: Collection, doc: StoredDocument): Promise<void> {
  const id = doc._id.toHexString();
  await (await getPool()).request()
    .input('id', sql.Char(24), idKey(id))
    .input('document', sql.NVarChar(sql.MAX), encodeDocument(id, doc))
    .query(`INSERT INTO ${tableNames[collection]} (id, document) VALUES (@id, @document)`);
}

export async function insertSqlDocumentIfMissing(
  collection: Collection,
  doc: StoredDocument,
  exists: (current: StoredDocument) => boolean,
): Promise<void> {
  const transaction = new sql.Transaction(await getPool());
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const rows = await new sql.Request(transaction)
      .query<DocumentRow>(`SELECT id, document FROM ${tableNames[collection]} WITH (UPDLOCK, HOLDLOCK)`);
    if (!rows.recordset.some(row => exists(decodeDocument(row.id, row.document)))) {
      const id = doc._id.toHexString();
      await new sql.Request(transaction)
        .input('id', sql.Char(24), idKey(id))
        .input('document', sql.NVarChar(sql.MAX), encodeDocument(id, doc))
        .query(`INSERT INTO ${tableNames[collection]} (id, document) VALUES (@id, @document)`);
    }
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function deleteSqlDocument(collection: Collection, id: string): Promise<void> {
  await (await getPool()).request().input('id', sql.Char(24), idKey(id))
    .query(`DELETE FROM ${tableNames[collection]} WHERE id = @id`);
}

export async function mutateSqlDocument(
  collection: Collection,
  id: string,
  mutate: (doc: StoredDocument) => StoredDocument,
): Promise<StoredDocument | null> {
  const key = idKey(id);
  const transaction = new sql.Transaction(await getPool());
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const existing = await new sql.Request(transaction).input('id', sql.Char(24), key)
      .query<DocumentRow>(`SELECT id, document FROM ${tableNames[collection]} WITH (UPDLOCK) WHERE id = @id`);
    if (!existing.recordset.length) {
      await transaction.commit();
      return null;
    }
    const doc = mutate(decodeDocument(existing.recordset[0].id, existing.recordset[0].document));
    const result = await new sql.Request(transaction)
      .input('id', sql.Char(24), key)
      .input('document', sql.NVarChar(sql.MAX), encodeDocument(key, doc))
      .query(`UPDATE ${tableNames[collection]} SET document = @document WHERE id = @id`);
    if (result.rowsAffected[0] !== 1) throw new Error('SQL document update failed');
    await transaction.commit();
    return doc;
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}
