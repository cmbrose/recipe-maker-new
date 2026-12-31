import { NextRequest } from 'next/server';
import { GET } from '@/app/api/ready/route';
import { checkNoSqlHealth } from '@/lib/db/nosql';

jest.mock('@/lib/db/nosql', () => ({ checkNoSqlHealth: jest.fn() }));
const check = jest.mocked(checkNoSqlHealth);
const token = 'a'.repeat(43);
beforeEach(() => { jest.resetAllMocks(); process.env.DATABASE_HEALTH_PROBE_TOKEN = token; });
afterAll(() => { delete process.env.DATABASE_HEALTH_PROBE_TOKEN; });

it('rejects anonymous requests without contacting the database', async () => {
  const result = await GET(new NextRequest('https://example.test/api/ready'));
  expect(result.status).toBe(401);
  expect(check).not.toHaveBeenCalled();
});
it('checks the database only for authenticated readiness requests', async () => {
  const request = new NextRequest('https://example.test/api/ready', { headers: { authorization: `Bearer ${token}` } });
  expect((await GET(request)).status).toBe(200);
  expect(check).toHaveBeenCalledTimes(1);
});
it('reports database failures as failures', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  check.mockRejectedValue(new Error('unavailable'));
  const request = new NextRequest('https://example.test/api/ready', { headers: { authorization: `Bearer ${token}` } });
  expect((await GET(request)).status).toBe(500);
  log.mockRestore();
});
