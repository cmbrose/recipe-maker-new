import { getDatabase } from '../client';
import { getMongoClient } from '../mongo';
import { MongoClient } from 'mongodb';

jest.mock('mongodb', () => ({
  MongoClient: jest.fn(),
}));

describe('MongoDB clients', () => {
  const originalUri = process.env.COSMOS_DB_CONNECTION_STRING;

  afterEach(() => {
    if (originalUri === undefined) {
      delete process.env.COSMOS_DB_CONNECTION_STRING;
    } else {
      process.env.COSMOS_DB_CONNECTION_STRING = originalUri;
    }
    jest.clearAllMocks();
  });

  it('rejects SRV connection strings before creating either client', async () => {
    process.env.COSMOS_DB_CONNECTION_STRING = 'mongodb+srv://user:secret@example.com';

    await expect(getDatabase()).rejects.toThrow('must use the mongodb:// scheme');
    await expect(getMongoClient()).rejects.toThrow('must use the mongodb:// scheme');
    expect(MongoClient).not.toHaveBeenCalled();
  });
});
