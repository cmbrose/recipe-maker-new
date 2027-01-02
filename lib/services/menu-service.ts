import { createDocument, deleteDocument, getDocument, listDocuments, mutateDocument, newId } from '@/lib/db/nosql';
import {
  CreateMenuInputSchema,
  UpdateMenuInputSchema,
  type Menu,
  type CreateMenuInput,
  type UpdateMenuInput,
} from '@/types/menu';
import type { Recipe } from '@/types/recipe';
import { getRecipesByIds } from './recipe-service';
import { MenuNotFoundError, MenuRecipeNotFoundError } from '@/lib/domain/errors';
import { normalizeDocumentId } from '@/lib/domain/ids';

const RECIPE_ID_BATCH_SIZE = 100;

function toMenu(menu: Menu): Menu {
  const { id, name, recipeIds, createdAt, updatedAt } = menu;
  return { id, name, recipeIds, createdAt, updatedAt };
}

function normalizeRecipeIds(recipeIds: string[]): string[] {
  return recipeIds.map(normalizeDocumentId);
}

async function getRecipesInBatches(ids: string[]): Promise<Recipe[]> {
  const recipes: Recipe[] = [];
  for (let offset = 0; offset < ids.length; offset += RECIPE_ID_BATCH_SIZE) {
    recipes.push(...await getRecipesByIds(ids.slice(offset, offset + RECIPE_ID_BATCH_SIZE)));
  }
  return recipes;
}

export async function listMenus(): Promise<Menu[]> {
  return (await listDocuments<Menu>('Menu')).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map(toMenu);
}
export async function getMenu(id: string): Promise<Menu | null> {
  const menu = await getDocument<Menu>('Menu', normalizeDocumentId(id));
  return menu ? toMenu(menu) : null;
}
export async function getMenuWithRecipes(id: string): Promise<(Menu & { recipes: Recipe[] }) | null> {
  const menu = await getMenu(id);
  if (!menu) return null;
  const recipes = new Map((await getRecipesInBatches(menu.recipeIds)).map(recipe => [recipe.id, recipe]));
  return {
    ...menu,
    recipes: menu.recipeIds.map(key => recipes.get(normalizeDocumentId(key))).filter((recipe): recipe is Recipe => !!recipe),
  };
}
export async function createMenu(input: CreateMenuInput): Promise<Menu> {
  const validated = CreateMenuInputSchema.parse(input);
  const recipeIds = normalizeRecipeIds(validated.recipeIds ?? []);
  const recipes = new Set((await getRecipesInBatches(recipeIds)).map(recipe => recipe.id));
  const missingRecipeId = recipeIds.find(recipeId => !recipes.has(recipeId));
  if (missingRecipeId) throw new MenuRecipeNotFoundError(missingRecipeId);

  const now = new Date();
  const menu: Menu = { id: newId(), name: validated.name, recipeIds, createdAt: now, updatedAt: now };
  await createDocument('Menu', menu);
  return toMenu(menu);
}
export async function updateMenu(input: UpdateMenuInput): Promise<Menu> {
  const validated = UpdateMenuInputSchema.parse(input);
  const id = normalizeDocumentId(validated.id);
  const { recipeIds, ...data } = validated;
  const changes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  let recipeIdsToSave: string[] | undefined;
  let existingRecipes = new Set<string>();

  if (recipeIds !== undefined) {
    recipeIdsToSave = normalizeRecipeIds(recipeIds);
    const current = await getMenu(id);
    if (!current) throw new MenuNotFoundError(id);
    const previouslyReferenced = new Set(normalizeRecipeIds(current.recipeIds));
    existingRecipes = new Set((await getRecipesInBatches(recipeIdsToSave)).map(recipe => recipe.id));
    const unavailableNewReference = recipeIdsToSave.find(recipeId =>
      !existingRecipes.has(recipeId) && !previouslyReferenced.has(recipeId),
    );
    if (unavailableNewReference) throw new MenuRecipeNotFoundError(unavailableNewReference);
  }

  const menu = await mutateDocument<Menu>('Menu', id, current => {
    if (recipeIdsToSave) {
      const currentReferences = new Set(normalizeRecipeIds(current.recipeIds));
      const unavailableReference = recipeIdsToSave.find(recipeId =>
        !existingRecipes.has(recipeId) && !currentReferences.has(recipeId),
      );
      if (unavailableReference) throw new MenuRecipeNotFoundError(unavailableReference);
    }

    return {
      ...current,
      ...changes,
      ...(recipeIdsToSave ? { recipeIds: recipeIdsToSave } : {}),
      updatedAt: new Date(),
    };
  });
  if (!menu) throw new MenuNotFoundError(id);
  return toMenu(menu);
}
export async function deleteMenu(id: string): Promise<void> {
  await deleteDocument('Menu', normalizeDocumentId(id));
}
export async function addRecipeToMenu(menuId: string, recipeId: string): Promise<Menu> {
  const normalizedMenuId = normalizeDocumentId(menuId);
  const normalizedRecipeId = normalizeDocumentId(recipeId);
  const currentMenu = await getMenu(normalizedMenuId);
  if (!currentMenu) throw new MenuNotFoundError(normalizedMenuId);
  if (normalizeRecipeIds(currentMenu.recipeIds).includes(normalizedRecipeId)) return currentMenu;
  if (!(await getRecipesInBatches([normalizedRecipeId])).some(recipe => recipe.id === normalizedRecipeId)) {
    throw new MenuRecipeNotFoundError(normalizedRecipeId);
  }

  const menu = await mutateDocument<Menu>('Menu', normalizedMenuId, current =>
    normalizeRecipeIds(current.recipeIds).includes(normalizedRecipeId) ? current :
      { ...current, recipeIds: [...normalizeRecipeIds(current.recipeIds), normalizedRecipeId], updatedAt: new Date() },
  );
  if (!menu) throw new MenuNotFoundError(normalizedMenuId);
  return toMenu(menu);
}
export async function removeRecipeFromMenu(menuId: string, recipeId: string): Promise<Menu> {
  const normalizedMenuId = normalizeDocumentId(menuId);
  const normalizedRecipeId = normalizeDocumentId(recipeId);
  const menu = await mutateDocument<Menu>('Menu', normalizedMenuId, current => {
    const recipeIds = current.recipeIds.filter(id => normalizeDocumentId(id) !== normalizedRecipeId);
    return recipeIds.length === current.recipeIds.length
      ? current
      : { ...current, recipeIds, updatedAt: new Date() };
  });
  if (!menu) throw new MenuNotFoundError(normalizedMenuId);
  return toMenu(menu);
}
export async function clearMenu(id: string): Promise<Menu> { return updateMenu({ id, recipeIds: [] }); }
export async function reorderMenuRecipes(id: string, recipeIds: string[]): Promise<Menu> { return updateMenu({ id, recipeIds }); }
export async function getMenusContainingRecipe(id: string): Promise<Menu[]> {
  const normalizedId = normalizeDocumentId(id);
  return (await listDocuments<Menu>('Menu', {
    query: 'SELECT DISTINCT VALUE c FROM c JOIN recipeId IN c.recipeIds WHERE LOWER(recipeId) = @recipeId',
    parameters: [{ name: '@recipeId', value: normalizedId }],
  })).map(toMenu);
}
export async function removeRecipeFromAllMenus(id: string): Promise<void> {
  for (const menu of await getMenusContainingRecipe(id)) await removeRecipeFromMenu(menu.id, id);
}
