import { BSON, Int32, ObjectId } from 'mongodb';
import { decodeDocument, sqlConfiguration } from '../sql-store';

describe('SQL store configuration and documents', () => {
  const originalEnv = { ...process.env };
  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('requires an explicit SQL destination and defaults to managed identity', () => {
    delete process.env.SQL_SERVER;
    delete process.env.SQL_DATABASE;
    expect(() => sqlConfiguration()).toThrow('SQL_SERVER and SQL_DATABASE');
    process.env.SQL_SERVER = 'example.database.windows.net';
    process.env.SQL_DATABASE = 'example';
    delete process.env.SQL_IDENTITY_MODE;
    expect(sqlConfiguration()).toMatchObject({
      authentication: { type: 'azure-active-directory-msi-app-service' },
      options: { encrypt: true, trustServerCertificate: false },
      pool: { min: 0 },
    });
    process.env.SQL_IDENTITY_MODE = 'developer';
    expect(sqlConfiguration().authentication?.type).toBe('azure-active-directory-default');
    process.env.SQL_IDENTITY_MODE = 'invalid';
    expect(() => sqlConfiguration()).toThrow('Invalid SQL_IDENTITY_MODE');
  });

  it('preserves canonical BSON values and rejects mismatched IDs', () => {
    const id = new ObjectId('000000000000000000000001');
    const createdAt = new Date('2026-01-02T03:04:05.123Z');
    const document = BSON.EJSON.stringify({ _id: id, legacyId: new Int32(42), createdAt }, { relaxed: false });
    const parsed = decodeDocument(id.toHexString(), document);
    expect(parsed.createdAt).toEqual(createdAt);
    expect(parsed.legacyId._bsontype).toBe('Int32');
    expect(() => decodeDocument('000000000000000000000002', document)).toThrow('ID mismatch');
    expect(() => decodeDocument('invalid', document)).toThrow('Invalid document ID');
    expect(() => decodeDocument(id.toHexString(), '{}')).toThrow('ID mismatch');
  });
});
