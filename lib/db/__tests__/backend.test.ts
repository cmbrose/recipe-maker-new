import { isSqlBackend } from '../backend';
import { MongoClient } from 'mongodb';
import { getRecipe } from '../../services/recipe-service';
import { getMenu } from '../../services/menu-service';
import { isEmailAllowed } from '../../services/user-service';
import { GET as health } from '../../../app/api/health/route';
import { GET as live } from '../../../app/api/live/route';
import { checkSqlHealth } from '../sql-store';
import { getDb } from '../mongo';
import * as recipes from '../../services/sql-recipe-service';
import * as menus from '../../services/sql-menu-service';
import * as users from '../../services/sql-user-service';

jest.mock('../../services/sql-recipe-service', () => ({ getRecipe: jest.fn() }));
jest.mock('../../services/sql-menu-service', () => ({ getMenu: jest.fn() }));
jest.mock('../../services/sql-user-service', () => ({ isEmailAllowed: jest.fn() }));
jest.mock('../sql-store', () => ({ checkSqlHealth: jest.fn() }));
jest.mock('../mongo', () => ({
  getDb: jest.fn(),
  getRecipesCollection: jest.fn(),
  ObjectId: jest.requireActual('mongodb').ObjectId,
}));

const originalEnv = { ...process.env };
afterEach(() => {
  process.env = { ...originalEnv };
  jest.clearAllMocks();
});

it('defaults to MongoDB, selects SQL explicitly and rejects unknown providers', () => {
  delete process.env.DATA_BACKEND;
  expect(isSqlBackend()).toBe(false);
  process.env.DATA_BACKEND = 'mongo';
  expect(isSqlBackend()).toBe(false);
  process.env.DATA_BACKEND = 'sql';
  expect(isSqlBackend()).toBe(true);
  process.env.DATA_BACKEND = 'typo';
  expect(() => isSqlBackend()).toThrow('DATA_BACKEND');
});

it('routes recipes, menus and the allowlist to SQL when enabled', async () => {
  process.env.DATA_BACKEND = 'sql';
  jest.mocked(recipes.getRecipe).mockResolvedValue(null);
  jest.mocked(menus.getMenu).mockResolvedValue(null);
  jest.mocked(users.isEmailAllowed).mockResolvedValue(true);
  expect(await getRecipe('id')).toBeNull();
  expect(await getMenu('id')).toBeNull();
  expect(await isEmailAllowed('a@example.test')).toBe(true);
  expect(recipes.getRecipe).toHaveBeenCalledWith('id');
  expect(menus.getMenu).toHaveBeenCalledWith('id');
});

it('does not wake SQL on liveness probes, but the deploy health check pings it', async () => {
  process.env.DATA_BACKEND = 'sql';
  const liveResponse = await live();
  expect(await liveResponse.json()).toEqual({ status: 'healthy' });
  expect(checkSqlHealth).not.toHaveBeenCalled();
  const ready = await health();
  expect(await ready.json()).toEqual({ status: 'healthy' });
  expect(checkSqlHealth).toHaveBeenCalledTimes(1);
});

it('retains the Mongo database ping for liveness checks', async () => {
  process.env.DATA_BACKEND = 'mongo';
  const db = new MongoClient('mongodb://localhost:27017').db('test');
  const ping = jest.spyOn(db, 'command').mockResolvedValue({ ok: 1 });
  jest.mocked(getDb).mockResolvedValue(db);
  const response = await live();
  expect(await response.json()).toEqual({ status: 'healthy' });
  expect(ping).toHaveBeenCalledWith({ ping: 1 });
});
