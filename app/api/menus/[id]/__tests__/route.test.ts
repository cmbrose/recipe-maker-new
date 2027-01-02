import { NextRequest } from 'next/server';
import { PUT } from '../route';
import { updateMenu } from '@/lib/services/menu-service';
import { requireAuth } from '@/lib/utils/auth';
import { MAX_REQUEST_BODY_BYTES } from '@/lib/security/body-limit';

jest.mock('@/lib/utils/auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/services/menu-service', () => ({
  getMenuWithRecipes: jest.fn(), updateMenu: jest.fn(), deleteMenu: jest.fn(),
}));

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(requireAuth).mockResolvedValue(null);
});

const id = 'a'.repeat(24);

it('uses the URL id, not a conflicting body id, for menu updates', async () => {
  const request = new NextRequest(`https://example.com/api/menus/${id}`, {
    method: 'PUT', body: JSON.stringify({ id: 'b'.repeat(24), name: 'Menu' }),
  });
  expect((await PUT(request, { params: Promise.resolve({ id }) })).status).toBe(200);
  expect(updateMenu).toHaveBeenCalledWith({ id, name: 'Menu' });
});

it('rejects malformed JSON without calling a service', async () => {
  const response = await PUT(new NextRequest('https://example.com/api/menus/target', {
    method: 'PUT', body: '{',
  }), { params: Promise.resolve({ id: 'target' }) });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: 'Invalid JSON' });
  expect(updateMenu).not.toHaveBeenCalled();
});

it('rejects chunked oversize JSON without calling a service', async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(MAX_REQUEST_BODY_BYTES));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const response = await PUT(new NextRequest('https://example.com/api/menus/target', {
    method: 'PUT', body: stream, duplex: 'half',
  } as NonNullable<ConstructorParameters<typeof NextRequest>[1]> & { duplex: 'half' }), { params: Promise.resolve({ id: 'target' }) });
  expect(response.status).toBe(413);
  expect(updateMenu).not.toHaveBeenCalled();
});
