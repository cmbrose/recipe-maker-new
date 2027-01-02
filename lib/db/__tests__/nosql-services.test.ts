import { getRecipe, getRecipesByIds, listRecipes, updateRecipe } from '@/lib/services/recipe-service';
import { addRecipeToMenu, getMenu, getMenuWithRecipes } from '@/lib/services/menu-service';
import { isEmailAllowed } from '@/lib/services/user-service';
import { listDocuments, getDocument, mutateDocument } from '@/lib/db/nosql';
import type { Menu } from '@/types/menu';

jest.mock('@/lib/db/nosql', () => ({
  listDocuments: jest.fn(), getDocument: jest.fn(), mutateDocument: jest.fn(),
  createDocument: jest.fn(), deleteDocument: jest.fn(), newId: jest.fn(),
  normalizeId: jest.requireActual('@/lib/db/nosql').normalizeId,
}));
jest.mock('@/lib/services/tag-service', () => ({ ensureTags: jest.fn(), getTagNames: jest.fn() }));
const list = jest.mocked(listDocuments);
const get = jest.mocked(getDocument);
const mutate = jest.mocked(mutateDocument);

beforeEach(() => jest.resetAllMocks());

it('filters, sorts and paginates without server-side sorting', async () => {
  const first = { id: '1'.repeat(24), name: 'Apple [pie]', tags: ['sweet'], sourceKind: 'manual', createdAt: new Date('2020-01-01'), updatedAt: new Date('2020-01-01') };
  const second = { ...first, id: '2'.repeat(24), name: 'Apple pie' };
  list.mockResolvedValue([first, second]);
  const result = await listRecipes({ search: '[pie]', tags: ['sweet'], limit: 1 });
  expect(result.total).toBe(1);
  expect(result.recipes[0].id).toBe(first.id);
});

it('updates recipes through an optimistic mutation', async () => {
  mutate.mockImplementation(async (_name, _id, fn) => fn({ id: '1'.repeat(24), createdAt: new Date(), name: 'Old' } as never));
  const result = await updateRecipe({ id: '1'.repeat(24), name: 'New' });
  expect(result.name).toBe('New');
});

it('preserves menu recipe order and avoids duplicate additions', async () => {
  const a = 'a'.repeat(24), b = 'b'.repeat(24);
  const menu = { id: '1'.repeat(24), name: 'menu', recipeIds: [b, a], createdAt: new Date(), updatedAt: new Date() };
  get.mockResolvedValue(menu);
  list.mockResolvedValue([{ id: a, createdAt: new Date() }, { id: b, createdAt: new Date() }]);
  expect((await getMenuWithRecipes(menu.id))?.recipes.map(recipe => recipe.id)).toEqual([b, a]);
  mutate.mockImplementation(async (_name, _id, fn) => fn(menu as never));
  expect((await addRecipeToMenu(menu.id, a)).recipeIds).toEqual([b, a]);
});

it('resolves uppercase menu references to normalized recipe IDs', async () => {
  const id = 'a'.repeat(24);
  const menu: Menu = { id: '1'.repeat(24), name: 'Menu', recipeIds: [id.toUpperCase()], createdAt: new Date(), updatedAt: new Date() };
  get.mockResolvedValue(menu);
  list.mockResolvedValue([{ id, createdAt: new Date() }]);
  expect((await getMenuWithRecipes('1'.repeat(24)))?.recipes.map(recipe => recipe.id)).toEqual([id]);
});

it('hides legacy fields from returned recipes and menus without changing stored documents', async () => {
  const recipe = { id: 'a'.repeat(24), name: 'Test', createdAt: new Date(), updatedAt: new Date(), legacyId: 42 };
  const menu = { id: 'b'.repeat(24), name: 'Menu', recipeIds: [recipe.id], createdAt: new Date(), updatedAt: new Date(), legacyField: true };
  get.mockResolvedValueOnce(recipe).mockResolvedValueOnce(menu);
  list.mockResolvedValue([recipe]);
  expect(await getRecipe(recipe.id)).not.toHaveProperty('legacyId');
  expect(await getMenu(menu.id)).not.toHaveProperty('legacyField');
  expect((await getRecipesByIds([recipe.id.toUpperCase()]))[0]).not.toHaveProperty('legacyId');
  expect(recipe.legacyId).toBe(42);
  expect(menu.legacyField).toBe(true);
  await expect(getRecipesByIds(['invalid'])).rejects.toThrow('Invalid document ID');
});

it('fails closed if the allowlist query fails', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  list.mockRejectedValue(new Error('unavailable'));
  expect(await isEmailAllowed('user@example.test')).toBe(false);
  log.mockRestore();
});
