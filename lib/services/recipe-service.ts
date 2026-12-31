import { createDocument, deleteDocument, getDocument, listDocuments, mutateDocument, newId, normalizeId } from '@/lib/db/nosql';
import type { Recipe, CreateRecipeInput, UpdateRecipeInput, RecipeFilters, RecipeListResult } from '@/types/recipe';

function toRecipe(recipe: Recipe): Recipe {
  const { id, name, prepTime, cookTime, totalTime, servings, ingredients, directions, previewUrl,
    source, sourceKind, tags, notes, lastViewed, createdAt, updatedAt } = recipe;
  return { id, name, prepTime, cookTime, totalTime, servings, ingredients, directions, previewUrl,
    source, sourceKind, tags, notes, lastViewed, createdAt, updatedAt };
}

export async function listRecipes(filters: RecipeFilters = {}): Promise<RecipeListResult> {
  const { search, tags, sourceKind, sort = 'created-desc', page = 1, limit = 20 } = filters;
  const pattern = search ? new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : undefined;
  const recipes = (await listDocuments<Recipe>('Recipe')).filter(recipe =>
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
  return { recipes: recipes.slice((page - 1) * limit, page * limit).map(toRecipe), total: recipes.length, page, limit, totalPages: Math.ceil(recipes.length / limit) };
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  const recipe = await getDocument<Recipe>('Recipe', id);
  return recipe ? toRecipe(recipe) : null;
}

export async function getRecipesByIds(ids: string[]): Promise<Recipe[]> {
  const requested = new Set(ids.map(normalizeId));
  return (await listDocuments<Recipe>('Recipe')).filter(recipe => requested.has(recipe.id)).map(toRecipe);
}

export async function getRecipeByUrl(url: string): Promise<Recipe | null> {
  const recipe = (await listDocuments<Recipe>('Recipe', { query: 'SELECT * FROM c WHERE c.source = @url', parameters: [{ name: '@url', value: url }] }))[0];
  return recipe ? toRecipe(recipe) : null;
}

export async function createRecipe(input: CreateRecipeInput): Promise<Recipe> {
  const now = new Date();
  const recipe: Recipe = { ...input, id: newId(), tags: input.tags || [], notes: input.notes || [], createdAt: now, updatedAt: now };
  await createDocument('Recipe', recipe);
  return toRecipe(recipe);
}

export async function updateRecipe(input: UpdateRecipeInput): Promise<Recipe> {
  const { id, ...data } = input;
  const changes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  const recipe = await mutateDocument<Recipe>('Recipe', id, current => ({ ...current, ...changes, updatedAt: new Date() }));
  if (!recipe) throw new Error('Recipe not found');
  return toRecipe(recipe);
}

export async function markRecipeAsViewed(id: string): Promise<void> {
  await mutateDocument<Recipe>('Recipe', id, current => ({ ...current, lastViewed: new Date() }));
}

export async function deleteRecipe(id: string): Promise<void> {
  await deleteDocument('Recipe', id);
}

export async function getAllTags(): Promise<string[]> {
  return Array.from(new Set((await listDocuments<Recipe>('Recipe')).flatMap(recipe => recipe.tags || []))).sort();
}

export function parseSearchQuery(query: string): { search?: string; tags: string[] } {
  const tags: string[] = [];
  const terms: string[] = [];
  for (const token of query.trim().split(/\s+/)) {
    if (token.startsWith('tag:')) {
      if (token.substring(4)) tags.push(token.substring(4));
    } else terms.push(token);
  }
  return { search: terms.length ? terms.join(' ') : undefined, tags };
}

export async function searchRecipesByQuery(query: string, filters: Omit<RecipeFilters, 'search' | 'tags'> = {}): Promise<RecipeListResult> {
  return listRecipes({ ...filters, ...parseSearchQuery(query) });
}

export async function getRecentlyViewedRecipes(limit = 10): Promise<Recipe[]> {
  return (await listDocuments<Recipe>('Recipe')).filter(recipe => recipe.lastViewed != null)
    .sort((a, b) => b.lastViewed!.getTime() - a.lastViewed!.getTime()).slice(0, limit).map(toRecipe);
}

export async function getRecentlyCreatedRecipes(limit = 10): Promise<Recipe[]> {
  return (await listDocuments<Recipe>('Recipe')).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit).map(toRecipe);
}
