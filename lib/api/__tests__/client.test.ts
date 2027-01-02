import { menuApi, recipeApi } from '../client';
import { recipeKeys } from '@/lib/hooks/useRecipes';

afterEach(() => jest.restoreAllMocks());

it('returns the menu array and populated menu detail from the API envelope', async () => {
  const recipe = { id: 'a'.repeat(24), name: 'Soup' };
  const menu = { id: 'b'.repeat(24), name: 'Weeknight', recipeIds: [recipe.id], recipes: [recipe] };
  const fetchMock = jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(Response.json({ data: [menu] }))
    .mockResolvedValueOnce(Response.json({ data: menu }));
  expect(await menuApi.list()).toEqual([menu]);
  expect(await menuApi.get(menu.id)).toEqual(menu);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('passes source, search, and pagination filters to the recipe endpoint', async () => {
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({
    data: { recipes: [], total: 0, page: 2, limit: 20, totalPages: 0 },
  }));
  await recipeApi.list({ sourceKind: 'manual', search: 'soup', page: 2, limit: 20 });
  const url = new URL(String(fetchMock.mock.calls[0][0]), 'https://example.com');
  expect(url.searchParams.get('sourceKind')).toBe('manual');
  expect(url.searchParams.get('search')).toBe('soup');
  expect(url.searchParams.get('page')).toBe('2');
});

it('serializes repeated tags and canonicalizes filter cache keys', () => {
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({ data: { recipes: [], total: 0, page: 1, limit: 20, totalPages: 0 } }));
  void recipeApi.list({ tags: [' quick ', 'dinner', 'quick'], search: '  soup  ' });
  const url = new URL(String(fetchMock.mock.calls[0][0]), 'https://example.com');
  expect(url.searchParams.getAll('tags')).toEqual(['dinner', 'quick']);
  expect(url.searchParams.get('search')).toBe('soup');
});

it('uses distinct cache keys for paged and infinite results', () => {
  const filters = { limit: 20 };
  expect(recipeKeys.list(filters)).not.toEqual(recipeKeys.infinite(filters));
});
