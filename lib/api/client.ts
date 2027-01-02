// API client for fetching data from the backend

import type { Recipe, RecipeFilters, CreateRecipeInput, RecipeChanges, RecipeListResult } from '@/types/recipe';
import type { CreateMenuInput, Menu, MenuWithRecipes, MenuChanges } from '@/types/menu';
import { serializeRecipeFilters } from '@/lib/utils/recipe-filters';
import { z } from 'zod';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

type RawRecipe = Omit<Recipe, 'createdAt' | 'updatedAt' | 'lastViewed'> & {
  createdAt: string;
  updatedAt: string;
  lastViewed?: string;
};
type RawMenu = Omit<Menu, 'createdAt' | 'updatedAt'> & {
  createdAt: string;
  updatedAt: string;
};
type RawRecipeList = Omit<RecipeListResult, 'recipes'> & { recipes: RawRecipe[] };
type RawMenuWithRecipes = RawMenu & { recipes: RawRecipe[] };

const timestamp = z.iso.datetime({ offset: true }).transform(value => new Date(value)).pipe(z.date());
const menuDates = z.object({ createdAt: timestamp, updatedAt: timestamp });
const recipeDates = menuDates.extend({ lastViewed: timestamp.optional() });

function parseRecipe(raw: RawRecipe): Recipe {
  const dates = recipeDates.parse(raw);
  return { ...raw, ...dates, lastViewed: dates.lastViewed };
}

function parseMenu(raw: RawMenu): Menu {
  return { ...raw, ...menuDates.parse(raw) };
}

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.message || error.error || `HTTP ${response.status}`);
  }

  const data = await response.json();
  return data.data || data;
}

// Recipe API
export const recipeApi = {
  getTags: () => fetchAPI<string[]>('/api/recipes/tags'),
  deleteTag: (tag: string) => fetchAPI<{ success: boolean }>('/api/recipes/tags', {
    method: 'DELETE',
    body: JSON.stringify({ tag }),
  }),

  list: async (filters?: RecipeFilters): Promise<RecipeListResult> => {
    const params = serializeRecipeFilters(filters);
    const query = params.toString();
    const result = await fetchAPI<RawRecipeList>(`/api/recipes${query ? `?${query}` : ''}`);
    return { ...result, recipes: result.recipes.map(parseRecipe) };
  },

  get: async (id: string) => {
    return parseRecipe(await fetchAPI<RawRecipe>(`/api/recipes/${id}`));
  },

  create: async (data: CreateRecipeInput) => {
    return parseRecipe(await fetchAPI<RawRecipe>(`/api/recipes`, {
      method: 'POST',
      body: JSON.stringify(data),
    }));
  },

  update: async (id: string, data: RecipeChanges) => {
    return parseRecipe(await fetchAPI<RawRecipe>(`/api/recipes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }));
  },

  delete: async (id: string) => {
    return fetchAPI<void>(`/api/recipes/${id}`, {
      method: 'DELETE',
    });
  },

  createFromUrl: async (url: string) => {
    return parseRecipe(await fetchAPI<RawRecipe>(`/api/recipes/from-url`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }));
  },
};

// Menu API
export const menuApi = {
  list: async () => {
    return (await fetchAPI<RawMenu[]>(`/api/menus`)).map(parseMenu);
  },

  get: async (id: string) => {
    const menu = await fetchAPI<RawMenuWithRecipes>(`/api/menus/${id}`);
    return { ...parseMenu(menu), recipes: menu.recipes.map(parseRecipe) } satisfies MenuWithRecipes;
  },

  create: async (data: CreateMenuInput) => {
    return parseMenu(await fetchAPI<RawMenu>(`/api/menus`, {
      method: 'POST',
      body: JSON.stringify(data),
    }));
  },

  update: async (id: string, data: MenuChanges) => {
    return parseMenu(await fetchAPI<RawMenu>(`/api/menus/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }));
  },

  delete: async (id: string) => {
    return fetchAPI<void>(`/api/menus/${id}`, {
      method: 'DELETE',
    });
  },

  addRecipe: async (menuId: string, recipeId: string) => {
    return parseMenu(await fetchAPI<RawMenu>(`/api/menus/${menuId}/recipes`, {
      method: 'POST',
      body: JSON.stringify({ recipeId }),
    }));
  },

  removeRecipe: async (menuId: string, recipeId: string) => {
    return parseMenu(await fetchAPI<RawMenu>(`/api/menus/${menuId}/recipes/${recipeId}`, {
      method: 'DELETE',
    }));
  },
};
