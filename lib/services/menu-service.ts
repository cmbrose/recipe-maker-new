import { createDocument, deleteDocument, getDocument, listDocuments, mutateDocument, newId, normalizeId } from '@/lib/db/nosql';
import type { Menu as MenuType, CreateMenuInput, UpdateMenuInput } from '@/types/menu';
import type { Recipe as RecipeType } from '@/types/recipe';
import { getRecipesByIds } from './recipe-service';

type Menu = MenuType<Date>;
type Recipe = RecipeType<Date>;

function toMenu(menu: Menu): Menu {
  const { id, name, recipeIds, createdAt, updatedAt } = menu;
  return { id, name, recipeIds, createdAt, updatedAt };
}

export async function listMenus(): Promise<Menu[]> {
  return (await listDocuments<Menu>('Menu')).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map(toMenu);
}
export async function getMenu(id: string): Promise<Menu | null> {
  const menu = await getDocument<Menu>('Menu', id);
  return menu ? toMenu(menu) : null;
}
export async function getMenuWithRecipes(id: string): Promise<(Menu & { recipes: Recipe[] }) | null> {
  const menu = await getMenu(id);
  if (!menu) return null;
  const recipes = new Map((await getRecipesByIds(menu.recipeIds)).map(recipe => [recipe.id, recipe]));
  return { ...menu, recipes: menu.recipeIds.map(key => recipes.get(normalizeId(key))).filter((recipe): recipe is Recipe => !!recipe) };
}
export async function createMenu(input: CreateMenuInput): Promise<Menu> {
  const now = new Date();
  const menu: Menu = { id: newId(), name: input.name, recipeIds: input.recipeIds || [], createdAt: now, updatedAt: now };
  await createDocument('Menu', menu);
  return toMenu(menu);
}
export async function updateMenu(input: UpdateMenuInput): Promise<Menu> {
  const { id, ...data } = input;
  const changes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  const menu = await mutateDocument<Menu>('Menu', id, current => ({ ...current, ...changes, updatedAt: new Date() }));
  if (!menu) throw new Error('Menu not found');
  return toMenu(menu);
}
export async function deleteMenu(id: string): Promise<void> { await deleteDocument('Menu', id); }
export async function addRecipeToMenu(menuId: string, recipeId: string): Promise<Menu> {
  const menu = await mutateDocument<Menu>('Menu', menuId, current => current.recipeIds.includes(recipeId) ? current :
    { ...current, recipeIds: [...current.recipeIds, recipeId], updatedAt: new Date() });
  if (!menu) throw new Error('Menu not found');
  return toMenu(menu);
}
export async function removeRecipeFromMenu(menuId: string, recipeId: string): Promise<Menu> {
  const menu = await mutateDocument<Menu>('Menu', menuId, current => ({
    ...current, recipeIds: current.recipeIds.filter(id => id !== recipeId), updatedAt: new Date(),
  }));
  if (!menu) throw new Error('Menu not found');
  return toMenu(menu);
}
export async function clearMenu(id: string): Promise<Menu> { return updateMenu({ id, recipeIds: [] }); }
export async function reorderMenuRecipes(id: string, recipeIds: string[]): Promise<Menu> { return updateMenu({ id, recipeIds }); }
export async function getMenusContainingRecipe(id: string): Promise<Menu[]> {
  const normalizedId = normalizeId(id);
  return (await listDocuments<Menu>('Menu', {
    query: 'SELECT * FROM c WHERE ARRAY_CONTAINS(c.recipeIds, @recipeId)',
    parameters: [{ name: '@recipeId', value: normalizedId }],
  })).map(toMenu);
}
export async function removeRecipeFromAllMenus(id: string): Promise<void> {
  for (const menu of await getMenusContainingRecipe(id)) await removeRecipeFromMenu(menu.id, id);
}
