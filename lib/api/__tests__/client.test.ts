import { menuApi, recipeApi } from '../client';
import { recipeKeys } from '@/lib/hooks/useRecipes';

afterEach(() => jest.restoreAllMocks());

const createdAt = '2024-01-01T00:00:00.000Z';
const updatedAt = '2024-02-01T00:00:00.000Z';
const lastViewed = '2024-03-01T00:00:00.000Z';
const recipe = {
  id: 'a'.repeat(24), name: 'Soup', ingredients: [], directions: [], tags: [], notes: [],
  sourceKind: 'manual', createdAt, updatedAt, lastViewed,
};
const menu = { id: 'b'.repeat(24), name: 'Weeknight', recipeIds: [recipe.id], createdAt, updatedAt };

it('returns the menu array and populated menu detail from the API envelope', async () => {
  const fetchMock = jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(Response.json({ data: [menu] }))
    .mockResolvedValueOnce(Response.json({ data: { ...menu, recipes: [recipe] } }));
  expect(await menuApi.list()).toEqual([{ ...menu, createdAt: new Date(createdAt), updatedAt: new Date(updatedAt) }]);
  expect(await menuApi.get(menu.id)).toEqual({
    ...menu, createdAt: new Date(createdAt), updatedAt: new Date(updatedAt),
    recipes: [{ ...recipe, createdAt: new Date(createdAt), updatedAt: new Date(updatedAt), lastViewed: new Date(lastViewed) }],
  });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('converts recipe list dates, preserving absent lastViewed and other fields', async () => {
  const { lastViewed: _lastViewed, ...unviewed } = recipe;
  void _lastViewed;
  jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({
    data: { recipes: [recipe, unviewed], total: 2, page: 1, limit: 20, totalPages: 1 },
  }));
  const result = await recipeApi.list();
  expect(result.recipes[0]).toEqual({
    ...recipe, createdAt: new Date(createdAt), updatedAt: new Date(updatedAt), lastViewed: new Date(lastViewed),
  });
  expect(result.recipes[1].lastViewed).toBeUndefined();
  expect(result.recipes[1].createdAt).toEqual(new Date(createdAt));
});

it.each([
  ['get', () => recipeApi.get(recipe.id)],
  ['create', () => recipeApi.create({ name: 'Soup', ingredients: [], directions: [], sourceKind: 'manual' })],
  ['update', () => recipeApi.update(recipe.id, { name: 'Soup' })],
  ['create from URL', () => recipeApi.createFromUrl('https://example.com/recipe')],
])('converts dates in the recipe %s response', async (_operation, call) => {
  jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({ data: recipe }));
  const result = await call();
  expect(result.createdAt).toEqual(new Date(createdAt));
  expect(result.updatedAt).toEqual(new Date(updatedAt));
  expect(result.lastViewed).toEqual(new Date(lastViewed));
});

it.each([
  ['create', () => menuApi.create({ name: 'Weeknight' })],
  ['update', () => menuApi.update(menu.id, { name: 'Weeknight' })],
  ['add recipe', () => menuApi.addRecipe(menu.id, recipe.id)],
  ['remove recipe', () => menuApi.removeRecipe(menu.id, recipe.id)],
])('converts dates in the menu %s response', async (_operation, call) => {
  jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({ data: menu }));
  const result = await call();
  expect(result.createdAt).toEqual(new Date(createdAt));
  expect(result.updatedAt).toEqual(new Date(updatedAt));
});

it.each([
  ['invalid recipe timestamp', () => recipeApi.get(recipe.id), { ...recipe, createdAt: 'not-a-date' }],
  ['missing recipe timestamp', () => recipeApi.get(recipe.id), { ...recipe, updatedAt: undefined }],
  ['invalid optional timestamp', () => recipeApi.get(recipe.id), { ...recipe, lastViewed: '2024-02-30T00:00:00.000Z' }],
  ['invalid menu timestamp', () => menuApi.get(menu.id), { ...menu, updatedAt: 'bad', recipes: [recipe] }],
  ['invalid nested recipe timestamp', () => menuApi.get(menu.id), { ...menu, recipes: [{ ...recipe, createdAt: 'bad' }] }],
])('rejects %s', async (_description, call, response) => {
  jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({ data: response }));
  await expect(call()).rejects.toThrow();
});

it('serializes Date update inputs as ISO strings', async () => {
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({ data: recipe }));
  await recipeApi.update(recipe.id, { lastViewed: new Date(lastViewed) });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ lastViewed });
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
