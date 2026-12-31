import { ObjectId, type Document } from 'mongodb';
import { deleteSqlDocument, getSqlDocument, insertSqlDocument, listSqlDocuments, mutateSqlDocument } from '@/lib/db/sql-store';
import type { CreateMenuInput, Menu, UpdateMenuInput } from '@/types/menu';

function toMenu(doc: Document): Menu {
  return { id: doc._id.toString(), name: doc.name, recipeIds: doc.recipeIds, createdAt: doc.createdAt, updatedAt: doc.updatedAt };
}

export async function listMenus(): Promise<Menu[]> {
  return (await listSqlDocuments('Menu')).map(toMenu)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function getMenu(id: string): Promise<Menu | null> {
  const doc = await getSqlDocument('Menu', id);
  return doc ? toMenu(doc) : null;
}

export async function createMenu(input: CreateMenuInput): Promise<Menu> {
  const now = new Date();
  const doc = { _id: new ObjectId(), name: input.name, recipeIds: input.recipeIds || [], createdAt: now, updatedAt: now };
  await insertSqlDocument('Menu', doc);
  return toMenu(doc);
}

export async function updateMenu(input: UpdateMenuInput): Promise<Menu> {
  const { id, ...data } = input;
  const changes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  const doc = await mutateSqlDocument('Menu', id, current => ({ ...current, ...changes, updatedAt: new Date() }));
  if (!doc) throw new Error('Menu not found');
  return toMenu(doc);
}

export async function deleteMenu(id: string): Promise<void> {
  await deleteSqlDocument('Menu', id);
}

export async function addRecipeToMenu(menuId: string, recipeId: string): Promise<Menu> {
  const doc = await mutateSqlDocument('Menu', menuId, current => {
    if (current.recipeIds.includes(recipeId)) return current;
    return { ...current, recipeIds: [...current.recipeIds, recipeId], updatedAt: new Date() };
  });
  if (!doc) throw new Error('Menu not found');
  return toMenu(doc);
}

export async function removeRecipeFromMenu(menuId: string, recipeId: string): Promise<Menu> {
  const doc = await mutateSqlDocument('Menu', menuId, current => ({
    ...current, recipeIds: current.recipeIds.filter((id: string) => id !== recipeId), updatedAt: new Date(),
  }));
  if (!doc) throw new Error('Menu not found');
  return toMenu(doc);
}

export async function clearMenu(menuId: string): Promise<Menu> {
  return updateMenu({ id: menuId, recipeIds: [] });
}

export async function reorderMenuRecipes(menuId: string, recipeIds: string[]): Promise<Menu> {
  return updateMenu({ id: menuId, recipeIds });
}

export async function getMenusContainingRecipe(recipeId: string): Promise<Menu[]> {
  return (await listSqlDocuments('Menu')).map(toMenu).filter(menu => menu.recipeIds.includes(recipeId));
}

export async function removeRecipeFromAllMenus(recipeId: string): Promise<void> {
  const menus = await getMenusContainingRecipe(recipeId);
  for (const menu of menus) {
    await mutateSqlDocument('Menu', menu.id, current => ({
      ...current, recipeIds: current.recipeIds.filter((id: string) => id !== recipeId), updatedAt: new Date(),
    }));
  }
}
