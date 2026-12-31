import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { sessionEmail } from '@/lib/security/session';
import { MAX_REQUEST_BODY_BYTES } from '@/lib/security/body-limit';

jest.mock('@/lib/security/session', () => ({ sessionEmail: jest.fn() }));

beforeEach(() => jest.mocked(sessionEmail).mockReset());

it('rejects Next-Action requests, including on non-API paths', async () => {
  const response = await proxy(new NextRequest('https://example.com/', { headers: { 'Next-Action': '' } }));
  expect(response.status).toBe(403);
  expect(response.headers.get('content-security-policy')).toContain("'nonce-");
});

it('limits signed-in users independently of IP and other users', async () => {
  jest.mocked(sessionEmail).mockResolvedValue('proxy-limit@example.com');
  for (let i = 0; i < 120; i++) {
    expect((await proxy(new NextRequest('https://example.com/api/recipes'))).status).toBe(200);
  }
  const blocked = await proxy(new NextRequest('https://example.com/api/recipes', {
    headers: { 'x-forwarded-for': '198.51.100.10' },
  }));
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get('content-security-policy')).toContain("'nonce-");
  expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
  jest.mocked(sessionEmail).mockResolvedValue('proxy-other@example.com');
  expect((await proxy(new NextRequest('https://example.com/api/recipes'))).status).toBe(200);
});

it('rejects chunked oversize bodies before forwarding', async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(MAX_REQUEST_BODY_BYTES));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const response = await proxy(new NextRequest('https://example.com/api/auth/callback/google', {
    method: 'POST', body, duplex: 'half',
  } as NonNullable<ConstructorParameters<typeof NextRequest>[1]> & { duplex: 'half' }));
  expect(response.status).toBe(413);
  expect(response.headers.get('content-security-policy')).toContain("'nonce-");
});
