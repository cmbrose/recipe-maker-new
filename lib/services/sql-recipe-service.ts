import { ObjectId, type Document } from 'mongodb';
import { deleteSqlDocument, getSqlDocument, insertSqlDocument, listSqlDocuments, mutateSqlDocument } from '@/lib/db/sql-store';
import type { CreateRecipeInput, Recipe, RecipeFilters, RecipeListResult, SourceKind, UpdateRecipeInput } from '@/types/recipe';

function toRecipe(doc: Document): Recipe {
  return {
    id: doc._id.toString(), name: doc.name, prepTime: doc.prepTime, cookTime: doc.cookTime,
    totalTime: doc.totalTime, servings: doc.servings, ingredients: doc.ingredients,
    directions: doc.directions, previewUrl: doc.previewUrl, source: doc.source,
    sourceKind: doc.sourceKind as SourceKind, tags: doc.tags, notes: doc.notes,
    lastViewed: doc.lastViewed, createdAt: doc.createdAt, updatedAt: doc.updatedAt,
  };
}

export async function listRecipes(filters: RecipeFilters = {}): Promise<RecipeListResult> {
  const { search, tags, sourceKind, sort = 'created-desc', page = 1, limit = 20 } = filters;
  const pattern = search ? new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : undefined;
  const recipes = (await listSqlDocuments('Recipe')).map(toRecipe).filter(recipe =>
    (!pattern || pattern.test(recipe.name)) &&
    (!tags?.length || tags.every(tag => recipe.tags?.includes(tag))) &&
    (!sourceKind || recipe.sourceKind === sourceKind)
  );
  const [field, direction] = sort.split('-');
  recipes.sort((a, b) => {
    if (field === 'viewed') {
      if (a.lastViewed && b.lastViewed) {
        const diff = b.lastViewed.getTime() - a.lastViewed.getTime();
        return direction === 'asc' ? -diff : diff;
      }
      if (a.lastViewed) return direction === 'asc' ? 1 : -1;
      if (b.lastViewed) return direction === 'asc' ? -1 : 1;
      return b.createdAt.getTime() - a.createdAt.getTime();
    }
    if (field === 'name') {
      const diff = a.name.localeCompare(b.name);
      return direction === 'asc' ? diff : -diff;
    }
    const diff = b.createdAt.getTime() - a.createdAt.getTime();
    return direction === 'asc' ? -diff : diff;
  });
  return {
    recipes: recipes.slice((page - 1) * limit, page * limit),
    total: recipes.length, page, limit, totalPages: Math.ceil(recipes.length / limit),
  };
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  const doc = await getSqlDocument('Recipe', id);
  return doc ? toRecipe(doc) : null;
}

export async function getRecipesByIds(ids: string[]): Promise<Recipe[]> {
  const requested = new Set(ids.map(id => new ObjectId(id).toHexString()));
  return (await listSqlDocuments('Recipe')).filter(doc => requested.has(doc._id.toHexString())).map(toRecipe);
}

export async function getRecipeByUrl(url: string): Promise<Recipe | null> {
  const doc = (await listSqlDocuments('Recipe')).find(recipe => recipe.source === url);
  return doc ? toRecipe(doc) : null;
}

export async function createRecipe(input: CreateRecipeInput): Promise<Recipe> {
  const now = new Date();
  const doc = {
    _id: new ObjectId(), name: input.name, prepTime: input.prepTime ?? undefined,
    cookTime: input.cookTime ?? undefined, totalTime: input.totalTime ?? undefined,
    servings: input.servings ?? undefined, ingredients: input.ingredients,
    directions: input.directions || [], previewUrl: input.previewUrl || undefined,
    source: input.source || undefined, sourceKind: input.sourceKind,
    tags: input.tags || [], notes: input.notes || [], createdAt: now, updatedAt: now,
  };
  await insertSqlDocument('Recipe', doc);
  return toRecipe(doc);
}

export async function updateRecipe(input: UpdateRecipeInput): Promise<Recipe> {
  const { id, ...data } = input;
  const changes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  const doc = await mutateSqlDocument('Recipe', id, current => ({ ...current, ...changes, updatedAt: new Date() }));
  if (!doc) throw new Error('Recipe not found');
  return toRecipe(doc);
}

export async function markRecipeAsViewed(id: string): Promise<void> {
  await mutateSqlDocument('Recipe', id, current => ({ ...current, lastViewed: new Date() }));
}

export async function deleteRecipe(id: string): Promise<void> {
  await deleteSqlDocument('Recipe', id);
}

export async function getAllTags(): Promise<string[]> {
  const recipes = (await listSqlDocuments('Recipe')).map(toRecipe);
  return Array.from(new Set(recipes.flatMap(recipe => recipe.tags || []))).sort();
}

export async function getRecentlyViewedRecipes(limit = 10): Promise<Recipe[]> {
  return (await listSqlDocuments('Recipe')).map(toRecipe)
    .filter(recipe => recipe.lastViewed != null)
    .sort((a, b) => b.lastViewed!.getTime() - a.lastViewed!.getTime()).slice(0, limit);
}

export async function getRecentlyCreatedRecipes(limit = 10): Promise<Recipe[]> {
  return (await listSqlDocuments('Recipe')).map(toRecipe)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
}
