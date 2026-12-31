import { NextRequest } from 'next/server';
import { PUT } from '../route';
import { getRecipe, updateRecipe } from '@/lib/services/recipe-service';
import { requireAuth } from '@/lib/utils/auth';

jest.mock('@/lib/utils/auth', () => ({ requireAuth: jest.fn(), getSession: jest.fn() }));
jest.mock('@/lib/services/recipe-service', () => ({
  getRecipe: jest.fn(), updateRecipe: jest.fn(), deleteRecipe: jest.fn(), markRecipeAsViewed: jest.fn(),
}));

it('uses the URL id, not a conflicting body id, for recipe updates', async () => {
  jest.mocked(requireAuth).mockResolvedValue(null);
  jest.mocked(getRecipe).mockResolvedValue({ id: 'target' } as Awaited<ReturnType<typeof getRecipe>>);
  const request = new NextRequest('https://example.com/api/recipes/target', {
    method: 'PUT', body: JSON.stringify({ id: 'other', name: 'Soup' }),
  });
  expect((await PUT(request, { params: Promise.resolve({ id: 'target' }) })).status).toBe(200);
  expect(updateRecipe).toHaveBeenCalledWith({ id: 'target', name: 'Soup' });
});
