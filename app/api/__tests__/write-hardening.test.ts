import { NextRequest } from 'next/server';
import { PUT as updateRecipeRoute } from '../recipes/[id]/route';
import { PUT as updateMenuRoute } from '../menus/[id]/route';
import { POST as importRoute } from '../recipes/from-url/route';
import { getRecipe, updateRecipe } from '@/lib/services/recipe-service';
import { updateMenu } from '@/lib/services/menu-service';
import { createRecipeFromUrl } from '@/lib/services/recipe-scraper-service';
import { requireAuth } from '@/lib/utils/auth';
import { MAX_REQUEST_BODY_BYTES } from '@/lib/security/body-limit';

jest.mock('@/lib/utils/auth', () => ({ requireAuth: jest.fn(), getSession: jest.fn() }));
jest.mock('@/lib/services/recipe-service', () => ({
  getRecipe: jest.fn(), updateRecipe: jest.fn(), deleteRecipe: jest.fn(), markRecipeAsViewed: jest.fn(),
}));
jest.mock('@/lib/services/menu-service', () => ({
  getMenuWithRecipes: jest.fn(), updateMenu: jest.fn(), deleteMenu: jest.fn(),
}));
jest.mock('@/lib/services/recipe-scraper-service', () => ({ createRecipeFromUrl: jest.fn() }));

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(requireAuth).mockResolvedValue(null);
});

function jsonRequest(path: string, value: unknown) {
  return new NextRequest(`https://example.com${path}`, { method: 'PUT', body: JSON.stringify(value) });
}

it('uses the URL id, not a conflicting body id, for recipe and menu writes', async () => {
  jest.mocked(getRecipe).mockResolvedValue({ id: 'target' } as Awaited<ReturnType<typeof getRecipe>>);
  const params = { params: Promise.resolve({ id: 'target' }) };
  expect((await updateRecipeRoute(jsonRequest('/api/recipes/target', { id: 'other', name: 'Soup' }), params)).status).toBe(200);
  expect(updateRecipe).toHaveBeenCalledWith({ id: 'target', name: 'Soup' });
  expect((await updateMenuRoute(jsonRequest('/api/menus/target', { id: 'other', name: 'Menu' }), params)).status).toBe(200);
  expect(updateMenu).toHaveBeenCalledWith({ id: 'target', name: 'Menu' });
});

it('rejects non-http import URLs before invoking the scraper', async () => {
  const response = await importRoute(new NextRequest('https://example.com/api/recipes/from-url', {
    method: 'POST', body: JSON.stringify({ url: 'file://allrecipes.com/a' }),
  }));
  expect(response.status).toBe(400);
  expect(createRecipeFromUrl).not.toHaveBeenCalled();
});

it('rejects malformed JSON without calling a service', async () => {
  const response = await updateMenuRoute(new NextRequest('https://example.com/api/menus/target', {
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
  const response = await updateMenuRoute(new NextRequest('https://example.com/api/menus/target', {
    method: 'PUT', body: stream, duplex: 'half',
  } as NonNullable<ConstructorParameters<typeof NextRequest>[1]> & { duplex: 'half' }), { params: Promise.resolve({ id: 'target' }) });
  expect(response.status).toBe(413);
  expect(updateMenu).not.toHaveBeenCalled();
});
