import { createDocument, deleteDocument, getDocument, listDocuments, mutateDocument, newId, normalizeId } from '@/lib/db/nosql';
import type { Recipe, CreateRecipeInput, UpdateRecipeInput, RecipeFilters, RecipeListResult, IngredientGroup } from '@/types/recipe';
import { ensureTags, getTagNames } from '@/lib/services/tag-service';

type IndexedUpdate<T> = { index: number; value: T };
export interface RecipeArrayUpdates {
  ingredientUpdates?: IndexedUpdate<IngredientGroup>[];
  directionUpdates?: IndexedUpdate<string>[];
  tagUpdates?: IndexedUpdate<string>[];
  noteUpdates?: IndexedUpdate<string>[];
}

export class RecipeNotFoundError extends Error {
  constructor() {
    super('Recipe not found');
  }
}

export class RecipeUpdateIndexError extends Error {
  constructor(index: number, length: number) {
    super(`Update index ${index} is out of bounds for array of length ${length}`);
  }
}

function applyIndexedUpdates<T>(base: T[], updates: IndexedUpdate<T>[]): T[] {
  const result = [...base];
  for (const { index, value } of updates) {
    if (!Number.isInteger(index) || index < 0 || index >= result.length) {
      throw new RecipeUpdateIndexError(index, result.length);
    }
    result[index] = value;
  }
  return result;
}

function toRecipe(recipe: Recipe): Recipe {
  const { id, name, prepTime, cookTime, totalTime, servings, ingredients, directions, previewUrl,
    source, sourceKind, tags, notes, lastViewed, createdAt, updatedAt } = recipe;
  return { id, name, prepTime, cookTime, totalTime, servings, ingredients, directions, previewUrl,
    source, sourceKind, tags, notes, lastViewed, createdAt, updatedAt };
}

export async function listRecipes(filters: RecipeFilters = {}): Promise<RecipeListResult> {
  const { search, tags, sourceKind, sort = 'created-desc', page = 1, limit = 20 } = filters;
  const conditions: string[] = [];
  const parameters: { name: string; value: string }[] = [];
  if (search) {
    conditions.push('CONTAINS(c.name, @search)');
    parameters.push({ name: '@search', value: search });
  }
  if (sourceKind) {
    conditions.push('c.sourceKind = @sourceKind');
    parameters.push({ name: '@sourceKind', value: sourceKind });
  }
  tags?.forEach((tag, index) => {
    conditions.push(`ARRAY_CONTAINS(c.tags, @tag${index})`);
    parameters.push({ name: `@tag${index}`, value: tag });
  });
  const query = conditions.length
    ? { query: `SELECT * FROM c WHERE ${conditions.join(' AND ')}`, parameters }
    : { query: 'SELECT * FROM c' };

  const pattern = search ? new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : undefined;
  const recipes = (await listDocuments<Recipe>('Recipe', query)).filter(recipe =>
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
  const requested = Array.from(new Set(ids.map(normalizeId)));
  if (requested.length > 100) throw new Error('At most 100 recipe IDs can be read at once');
  if (!requested.length) return [];
  const parameters = requested.map((id, index) => ({ name: `@id${index}`, value: id }));
  const recipes = await listDocuments<Recipe>('Recipe', {
    query: `SELECT * FROM c WHERE c.id IN (${parameters.map(param => param.name).join(', ')})`,
    parameters,
  });
  const byId = new Map(recipes.map(recipe => [recipe.id, recipe]));
  return requested.map(id => byId.get(id)).filter((recipe): recipe is Recipe => !!recipe).map(toRecipe);
}

export async function getRecipeByUrl(url: string): Promise<Recipe | null> {
  const recipe = (await listDocuments<Recipe>('Recipe', { query: 'SELECT * FROM c WHERE c.source = @url', parameters: [{ name: '@url', value: url }] }))[0];
  return recipe ? toRecipe(recipe) : null;
}

export async function createRecipe(input: CreateRecipeInput): Promise<Recipe> {
  const now = new Date();
  const recipe: Recipe = { ...input, id: newId(), tags: input.tags || [], notes: input.notes || [], createdAt: now, updatedAt: now };
  await ensureTags(recipe.tags);
  await createDocument('Recipe', recipe);
  return toRecipe(recipe);
}

export async function updateRecipe(input: UpdateRecipeInput, updates: RecipeArrayUpdates = {}): Promise<Recipe> {
  const { id, ...data } = input;
  const changes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  if (typeof data.lastViewed === 'string') {
    const lastViewed = new Date(data.lastViewed);
    if (Number.isNaN(lastViewed.valueOf())) throw new Error('Invalid lastViewed date');
    changes.lastViewed = lastViewed;
  }
  const recipe = await mutateDocument<Recipe>('Recipe', id, async current => {
    const next = {
      ...current,
      ...changes,
      ...(updates.ingredientUpdates?.length ? { ingredients: applyIndexedUpdates(data.ingredients ?? current.ingredients, updates.ingredientUpdates) } : {}),
      ...(updates.directionUpdates?.length ? { directions: applyIndexedUpdates(data.directions ?? current.directions, updates.directionUpdates) } : {}),
      ...(updates.tagUpdates?.length ? { tags: applyIndexedUpdates(data.tags ?? current.tags, updates.tagUpdates) } : {}),
      ...(updates.noteUpdates?.length ? { notes: applyIndexedUpdates(data.notes ?? current.notes, updates.noteUpdates) } : {}),
      updatedAt: new Date(),
    };
    await ensureTags(next.tags || []);
    return next;
  });
  if (!recipe) throw new RecipeNotFoundError();
  return toRecipe(recipe);
}

export async function markRecipeAsViewed(id: string): Promise<void> {
  await mutateDocument<Recipe>('Recipe', id, current => ({ ...current, lastViewed: new Date() }));
}

export async function deleteRecipe(id: string): Promise<void> {
  await deleteDocument('Recipe', id);
}

export async function getAllTags(): Promise<string[]> {
  return getTagNames();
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
