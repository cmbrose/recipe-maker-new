import { createDocument, getDocument, mutateDocument, newId } from '@/lib/db/nosql';
import { getRecipesByIds } from '../recipe-service';
import {
  addRecipeToMenu,
  createMenu,
  getMenusContainingRecipe,
  getMenuWithRecipes,
  removeRecipeFromMenu,
  updateMenu,
} from '../menu-service';
import { MenuRecipeNotFoundError } from '@/lib/domain/errors';
import type { Menu } from '@/types/menu';
import type { Recipe } from '@/types/recipe';

jest.mock('@/lib/db/nosql', () => ({
  createDocument: jest.fn(),
  deleteDocument: jest.fn(),
  getDocument: jest.fn(),
  listDocuments: jest.fn(),
  mutateDocument: jest.fn(),
  newId: jest.fn(),
}));
jest.mock('../recipe-service', () => ({ getRecipesByIds: jest.fn() }));

const menuId = 'f'.repeat(24);
const activeRecipeId = 'a'.repeat(24);
const deletedRecipeId = 'b'.repeat(24);
const recipe: Recipe = {
  id: activeRecipeId,
  name: 'Soup',
  ingredients: [{ ingredients: ['water'] }],
  directions: ['Boil'],
  sourceKind: 'manual',
  tags: [],
  notes: [],
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-01-01'),
};
const menu: Menu = {
  id: menuId,
  name: 'Dinner',
  recipeIds: [activeRecipeId, deletedRecipeId],
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-01-01'),
};

beforeEach(() => jest.resetAllMocks());

it('normalizes referenced recipe IDs when creating a menu', async () => {
  jest.mocked(getRecipesByIds).mockResolvedValue([recipe]);
  jest.mocked(newId).mockReturnValue(menuId);

  const created = await createMenu({ name: 'Dinner', recipeIds: [activeRecipeId.toUpperCase()] });

  expect(created.recipeIds).toEqual([activeRecipeId]);
  expect(getRecipesByIds).toHaveBeenCalledWith([activeRecipeId]);
  expect(createDocument).toHaveBeenCalledWith('Menu', expect.objectContaining({ recipeIds: [activeRecipeId] }));
});

it('rejects duplicate or missing recipe references when creating a menu', async () => {
  await expect(createMenu({
    name: 'Dinner',
    recipeIds: [activeRecipeId, activeRecipeId.toUpperCase()],
  })).rejects.toMatchObject({ name: 'ZodError' });
  jest.mocked(getRecipesByIds).mockResolvedValue([]);
  await expect(createMenu({ name: 'Dinner', recipeIds: [activeRecipeId] }))
    .rejects.toBeInstanceOf(MenuRecipeNotFoundError);
  expect(createDocument).not.toHaveBeenCalled();
});

it('preserves deleted recipe references when updating a menu', async () => {
  jest.mocked(getDocument).mockResolvedValue(menu);
  jest.mocked(getRecipesByIds).mockResolvedValue([recipe]);
  jest.mocked(mutateDocument).mockImplementation(async (_collection, _id, mutate) => mutate(menu));

  const updated = await updateMenu({
    id: menuId,
    recipeIds: [deletedRecipeId.toUpperCase(), activeRecipeId],
  });

  expect(updated.recipeIds).toEqual([deletedRecipeId, activeRecipeId]);
});

it('rejects adding a newly referenced recipe that does not exist', async () => {
  jest.mocked(getDocument).mockResolvedValue(menu);
  jest.mocked(getRecipesByIds).mockResolvedValue([]);

  await expect(updateMenu({ id: menuId, recipeIds: ['c'.repeat(24)] }))
    .rejects.toBeInstanceOf(MenuRecipeNotFoundError);
  expect(mutateDocument).not.toHaveBeenCalled();
});

it('requires a recipe to exist before adding it and normalizes removal IDs', async () => {
  jest.mocked(getDocument).mockResolvedValue(menu);
  jest.mocked(getRecipesByIds).mockResolvedValue([recipe]);
  jest.mocked(mutateDocument).mockImplementation(async (_collection, _id, mutate) => mutate(menu));

  await expect(addRecipeToMenu(menuId, 'c'.repeat(24))).rejects.toBeInstanceOf(MenuRecipeNotFoundError);
  const updated = await removeRecipeFromMenu(menuId, deletedRecipeId.toUpperCase());
  expect(updated.recipeIds).toEqual([activeRecipeId]);
});

it('matches recipe membership IDs without regard to legacy letter casing', async () => {
  const legacyMenu = { ...menu, recipeIds: [activeRecipeId.toUpperCase()] };
  const { listDocuments } = jest.requireMock('@/lib/db/nosql') as {
    listDocuments: jest.Mock;
  };
  listDocuments.mockResolvedValue([legacyMenu]);

  await expect(getMenusContainingRecipe(activeRecipeId)).resolves.toEqual([legacyMenu]);

  expect(listDocuments).toHaveBeenCalledWith('Menu', {
    query: expect.stringContaining('LOWER(recipeId) = @recipeId'),
    parameters: [{ name: '@recipeId', value: activeRecipeId }],
  });
});

it('preserves recipe order and reads menus with more than 100 recipe IDs in batches', async () => {
  const recipes = Array.from({ length: 101 }, (_, index): Recipe => ({
    ...recipe,
    id: index.toString(16).padStart(24, '0'),
  }));
  const largeMenu: Menu = { ...menu, recipeIds: recipes.map(item => item.id) };
  const byId = new Map(recipes.map(item => [item.id, item]));
  jest.mocked(getDocument).mockResolvedValue(largeMenu);
  jest.mocked(getRecipesByIds).mockImplementation(async ids =>
    ids.map(id => byId.get(id)).filter((item): item is Recipe => item !== undefined),
  );

  const result = await getMenuWithRecipes(menuId);

  expect(getRecipesByIds).toHaveBeenCalledTimes(2);
  expect(jest.mocked(getRecipesByIds).mock.calls.map(([ids]) => ids.length)).toEqual([100, 1]);
  expect(result?.recipes.map(item => item.id)).toEqual(largeMenu.recipeIds);
});
