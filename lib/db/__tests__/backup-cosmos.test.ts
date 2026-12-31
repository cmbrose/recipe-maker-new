import { BSON, ObjectId, Long } from 'mongodb';
import { canonicalEjson, checksum, connectionString, putAndVerify, snapshot, token } from '../../../scripts/backup-cosmos';

describe('Cosmos backup helpers', () => {
  const originalEnv = { ...process.env };
  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it('preserves BSON types and orders documents independently of source order', async () => {
    const docs = [
      { _id: new ObjectId('000000000000000000000002'), value: Long.fromString('9007199254740993') },
      { _id: new ObjectId('000000000000000000000001'), date: new Date('2026-01-02T03:04:05.000Z') },
    ];
    const db = { collection: () => ({ find: () => ({ toArray: async () => docs }) }) };
    const first = await snapshot(db, 'Recipe');
    docs.reverse();
    const second = await snapshot(db, 'Recipe');

    expect(first).toEqual(second);
    expect(first.count).toBe(2);
    expect(first.content).toContain('"$oid"');
    expect(first.content).toContain('"$date"');
    expect(first.content).toContain('"$numberLong"');
    expect(canonicalEjson(BSON.EJSON.parse(first.content, { relaxed: false }))).toBe(first.content.trim());
  });

  it('rejects duplicate document IDs', async () => {
    const docs = [{ _id: new ObjectId('000000000000000000000001') }, { _id: new ObjectId('000000000000000000000001') }];
    const db = { collection: () => ({ find: () => ({ toArray: async () => docs }) }) };
    await expect(snapshot(db, 'Recipe')).rejects.toThrow('Duplicate document ID');
  });

  it('uploads without overwriting and verifies the downloaded content', async () => {
    const fetchMock = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(new Response('backup', { status: 200 }));

    await putAndVerify('https://example.blob.core.windows.net/backups/date', 'Recipe.ejson', 'backup', 'token');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(request.headers).toMatchObject({ 'if-none-match': '*' });
    expect(checksum('backup')).toHaveLength(64);
  });

  it('fails when downloaded content differs', async () => {
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(new Response('different', { status: 200 }));
    await expect(putAndVerify('https://example.blob.core.windows.net/backups/date', 'Recipe.ejson', 'backup', 'token'))
      .rejects.toThrow('did not match');
  });

  it('selects the user-assigned managed identity for token requests', async () => {
    process.env.IDENTITY_ENDPOINT = 'http://127.0.0.1/token';
    process.env.IDENTITY_HEADER = 'local-test-header';
    process.env.AZURE_CLIENT_ID = 'test-client-id';
    const fetchMock = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce(Response.json({ access_token: 'test-token' }));

    await expect(token('https://storage.azure.com/')).resolves.toBe('test-token');
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('client_id')).toBe('test-client-id');
    expect(url.searchParams.get('resource')).toBe('https://storage.azure.com/');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ 'X-IDENTITY-HEADER': 'local-test-header' });
  });

  it('constructs the connection from the read-only Cosmos key', async () => {
    process.env.IDENTITY_ENDPOINT = 'http://127.0.0.1/token';
    process.env.IDENTITY_HEADER = 'local-test-header';
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce(Response.json({ access_token: 'test-token' }))
      .mockResolvedValueOnce(Response.json({ primaryReadonlyMasterKey: 'key/with+special=' }));

    const uri = await connectionString('/subscriptions/test/resourceGroups/group/providers/Microsoft.DocumentDB/databaseAccounts/recipe-cosmos');
    expect(uri).toContain('key%2Fwith%2Bspecial%3D');
    expect(uri).toContain('recipe-cosmos.mongo.cosmos.azure.com:10255');
    expect(uri).toContain('tls=true');
  });
});
