import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';

jest.mock('@/lib/security/client', () => ({ clientIp: () => 'test', isCrawler: () => false }));
jest.mock('@/lib/security/rate-limit', () => ({ rateLimit: () => 0 }));
jest.mock('@/lib/security/session', () => ({ sessionEmail: async () => null }));

afterEach(() => { delete process.env.WRITE_FREEZE; });

it.each([
  ['GET', '/api/recipes/0123456789abcdef01234567'],
  ['POST', '/api/recipes'],
  ['POST', '/api/mcp'],
  ['GET', '/recipes/0123456789abcdef01234567'],
])('blocks %s %s while frozen', async (method, path) => {
  process.env.WRITE_FREEZE = 'true';
  const result = await proxy(new NextRequest(`https://example.test${path}`, { method }));
  expect(result.status).toBe(503);
  expect(result.headers.get('cache-control')).toBe('no-store');
  expect(result.headers.get('content-security-policy')).toContain("'nonce-");
});

it.each(['/api/live', '/api/health', '/api/ready'])('allows %s while frozen', async path => {
  process.env.WRITE_FREEZE = 'true';
  expect((await proxy(new NextRequest(`https://example.test${path}`))).status).toBe(200);
});

it('permits requests when unfrozen', async () => {
  process.env.WRITE_FREEZE = 'false';
  expect((await proxy(new NextRequest('https://example.test/api/recipes'))).status).toBe(200);
});
