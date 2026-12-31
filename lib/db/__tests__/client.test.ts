const mockDb = jest.fn();
const mockConnect = jest.fn();

jest.mock('mongodb', () => ({
  MongoClient: jest.fn().mockImplementation(() => ({ connect: mockConnect, db: mockDb })),
  ObjectId: jest.fn(),
}));

import { getDatabase } from '../client';
import { getDb } from '../mongo';

beforeEach(() => {
  process.env.COSMOS_DB_CONNECTION_STRING = 'mongodb://localhost:27017';
  mockConnect.mockResolvedValue({ db: mockDb });
  mockDb.mockClear();
});

afterAll(() => {
  delete process.env.COSMOS_DB_CONNECTION_STRING;
  delete process.env.COSMOS_DB_NAME;
});

it('defaults to the production database name', async () => {
  delete process.env.COSMOS_DB_NAME;
  await getDatabase();
  expect(mockDb).toHaveBeenCalledWith('recipe-maker');
});

it('uses an explicitly configured isolated database', async () => {
  process.env.COSMOS_DB_NAME = 'recipe-maker-mcp-test';
  await getDatabase();
  expect(mockDb).toHaveBeenCalledWith('recipe-maker-mcp-test');
});

it('uses the isolated database for the health-check client too', async () => {
  process.env.COSMOS_DB_NAME = 'recipe-maker-mcp-test';
  await getDb();
  expect(mockDb).toHaveBeenCalledWith('recipe-maker-mcp-test');
});
