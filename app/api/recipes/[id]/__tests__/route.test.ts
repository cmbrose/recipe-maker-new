import { NextRequest } from 'next/server';
import { GET, PUT } from '../route';
import { getRecipe, markRecipeAsViewed, updateRecipe } from '@/lib/services/recipe-service';
import { getAllowedSession, requireAuth } from '@/lib/utils/auth';

jest.mock('@/lib/utils/auth', () => ({ requireAuth: jest.fn(), getAllowedSession: jest.fn() }));
jest.mock('@/lib/services/recipe-service', () => ({
  getRecipe: jest.fn(), updateRecipe: jest.fn(), deleteRecipe: jest.fn(), markRecipeAsViewed: jest.fn(),
}));

beforeEach(() => jest.resetAllMocks());

const id = 'a'.repeat(24);

it('uses the URL id, not a conflicting body id, for recipe updates', async () => {
  jest.mocked(requireAuth).mockResolvedValue(null);
  jest.mocked(getRecipe).mockResolvedValue({ id } as Awaited<ReturnType<typeof getRecipe>>);
  const request = new NextRequest(`https://example.com/api/recipes/${id}`, {
    method: 'PUT', body: JSON.stringify({ id: 'b'.repeat(24), name: 'Soup' }),
  });

  expect((await PUT(request, { params: Promise.resolve({ id }) })).status).toBe(200);
  expect(updateRecipe).toHaveBeenCalledWith({ id, name: 'Soup' });
});

it('does not mark a recipe viewed for a session that is no longer allowed', async () => {
  jest.mocked(getRecipe).mockResolvedValue({ id } as Awaited<ReturnType<typeof getRecipe>>);
  jest.mocked(getAllowedSession).mockResolvedValue(null);
  const request = new NextRequest(`https://example.com/api/recipes/${id}`);
  expect((await GET(request, { params: Promise.resolve({ id }) })).status).toBe(200);
  expect(markRecipeAsViewed).not.toHaveBeenCalled();
});

it('passes explicit empty optional fields through an update', async () => {
  jest.mocked(requireAuth).mockResolvedValue(null);
  jest.mocked(getRecipe).mockResolvedValue({ id } as Awaited<ReturnType<typeof getRecipe>>);
  const request = new NextRequest(`https://example.com/api/recipes/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ prepTime: '', cookTime: '', totalTime: '', servings: '', previewUrl: '', source: '' }),
  });
  expect((await PUT(request, { params: Promise.resolve({ id }) })).status).toBe(200);
  expect(updateRecipe).toHaveBeenCalledWith({
    id, prepTime: '', cookTime: '', totalTime: '', servings: '', previewUrl: '', source: '',
  });
});
