import { isSqlBackend } from '../backend';
import { MongoClient } from 'mongodb';
import { NextRequest } from 'next/server';
import { getRecipe } from '../../services/recipe-service';
import { getMenu } from '../../services/menu-service';
import { isEmailAllowed } from '../../services/user-service';
import { GET as health } from '../../../app/api/health/route';
import { GET as live } from '../../../app/api/live/route';
import { GET as ready } from '../../../app/api/ready/route';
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

it('does not wake SQL on public liveness or health probes', async () => {
  process.env.DATA_BACKEND = 'sql';
  const liveResponse = await live();
  expect(await liveResponse.json()).toEqual({ status: 'healthy' });
  expect(checkSqlHealth).not.toHaveBeenCalled();
  const healthResponse = await health();
  expect(await healthResponse.json()).toEqual({ status: 'healthy' });
  expect(checkSqlHealth).not.toHaveBeenCalled();
});

it('requires a valid dedicated token before checking SQL readiness', async () => {
  process.env.DATA_BACKEND = 'sql';
  process.env.SQL_HEALTH_PROBE_TOKEN = 'a'.repeat(43);
  const request = (token?: string) => new NextRequest('http://localhost/api/ready', {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  expect((await ready(request())).status).toBe(401);
  expect((await ready(request('b'.repeat(43)))).status).toBe(401);
  expect((await ready(request('short'))).status).toBe(401);
  expect(checkSqlHealth).not.toHaveBeenCalled();
  expect(await (await ready(request('a'.repeat(43)))).json()).toEqual({ status: 'healthy' });
  expect(checkSqlHealth).toHaveBeenCalledTimes(1);
});

it('fails closed without a configured SQL readiness token or on a SQL error', async () => {
  process.env.DATA_BACKEND = 'sql';
  process.env.SQL_HEALTH_PROBE_TOKEN = 'too-short';
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const request = new NextRequest('http://localhost/api/ready', {
    headers: { authorization: `Bearer ${'a'.repeat(43)}` },
  });
  expect((await ready(request)).status).toBe(503);
  expect(checkSqlHealth).not.toHaveBeenCalled();
  process.env.SQL_HEALTH_PROBE_TOKEN = 'a'.repeat(43);
  jest.mocked(checkSqlHealth).mockRejectedValue(new Error('unavailable'));
  expect((await ready(request)).status).toBe(500);
  log.mockRestore();
});

it('retains the Mongo database ping for liveness checks', async () => {
  process.env.DATA_BACKEND = 'mongo';
  const db = new MongoClient('mongodb://localhost:27017').db('test');
  const ping = jest.spyOn(db, 'command').mockResolvedValue({ ok: 1 });
  jest.mocked(getDb).mockResolvedValue(db);
  const response = await live();
  expect(await response.json()).toEqual({ status: 'healthy' });
  expect(ping).toHaveBeenCalledWith({ ping: 1 });
  expect((await ready(new NextRequest('http://localhost/api/ready'))).status).toBe(200);
  expect(ping).toHaveBeenCalledTimes(2);
});
