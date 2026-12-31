import { ObjectId, BSON } from 'mongodb';
import { readSqlSnapshot } from '../../../scripts/backup-sql';

jest.mock('mssql', () => {
  const begin = jest.fn();
  const commit = jest.fn();
  const rollback = jest.fn();
  const query = jest.fn();
  return {
    ISOLATION_LEVEL: { SNAPSHOT: 32 },
    Transaction: jest.fn(() => ({ begin, commit, rollback })),
    Request: jest.fn(() => ({ query })),
    testMocks: { begin, commit, rollback, query },
  };
});

const mocks: {
  begin: jest.Mock;
  commit: jest.Mock;
  rollback: jest.Mock;
  query: jest.Mock;
} = jest.requireMock('mssql').testMocks;

beforeEach(() => {
  jest.clearAllMocks();
  mocks.query.mockReset();
});

it('reads every collection inside one snapshot transaction', async () => {
  const id = new ObjectId('000000000000000000000001');
  const document = BSON.EJSON.stringify({ _id: id }, { relaxed: false });
  mocks.query.mockResolvedValue({ recordset: [{ id: id.toHexString(), document }] });
  const result = await readSqlSnapshot({});
  expect(mocks.begin).toHaveBeenCalledWith(32);
  expect(mocks.query).toHaveBeenCalledTimes(3);
  expect(mocks.commit).toHaveBeenCalledTimes(1);
  expect(mocks.rollback).not.toHaveBeenCalled();
  expect(result).toMatchObject({
    Recipe: { count: 1 }, Menu: { count: 1 }, AllowedUser: { count: 1 },
  });
});

it('rolls back and reports a failed snapshot instead of returning partial data', async () => {
  mocks.query.mockRejectedValue(new Error('query failed'));
  await expect(readSqlSnapshot({})).rejects.toThrow('query failed');
  expect(mocks.commit).not.toHaveBeenCalled();
  expect(mocks.rollback).toHaveBeenCalledTimes(1);
});
