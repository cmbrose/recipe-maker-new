// API client for fetching data from the backend

import type { RecipeDto, RecipeFilters, CreateRecipeInput, UpdateRecipeInputData, RecipeListResultDto } from '@/types/recipe';
import type { CreateMenuInput, MenuDto, MenuWithRecipesDto, UpdateMenuInputData } from '@/types/menu';
import { serializeRecipeFilters } from '@/lib/utils/recipe-filters';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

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
  list: async (filters?: RecipeFilters): Promise<RecipeListResultDto> => {
    const params = serializeRecipeFilters(filters);
    const query = params.toString();
    return fetchAPI<RecipeListResultDto>(`/api/recipes${query ? `?${query}` : ''}`);
  },

  get: async (id: string) => {
    return fetchAPI<RecipeDto>(`/api/recipes/${id}`);
  },

  create: async (data: CreateRecipeInput) => {
    return fetchAPI<RecipeDto>(`/api/recipes`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  update: async (id: string, data: UpdateRecipeInputData) => {
    return fetchAPI<RecipeDto>(`/api/recipes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  delete: async (id: string) => {
    return fetchAPI<void>(`/api/recipes/${id}`, {
      method: 'DELETE',
    });
  },

  createFromUrl: async (url: string) => {
    return fetchAPI<RecipeDto>(`/api/recipes/from-url`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  },
};

// Menu API
export const menuApi = {
  list: async () => {
    return fetchAPI<MenuDto[]>(`/api/menus`);
  },

  get: async (id: string) => {
    return fetchAPI<MenuWithRecipesDto>(`/api/menus/${id}`);
  },

  create: async (data: CreateMenuInput) => {
    return fetchAPI<MenuDto>(`/api/menus`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  update: async (id: string, data: UpdateMenuInputData) => {
    return fetchAPI<MenuDto>(`/api/menus/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  delete: async (id: string) => {
    return fetchAPI<void>(`/api/menus/${id}`, {
      method: 'DELETE',
    });
  },

  addRecipe: async (menuId: string, recipeId: string) => {
    return fetchAPI<MenuDto>(`/api/menus/${menuId}/recipes`, {
      method: 'POST',
      body: JSON.stringify({ recipeId }),
    });
  },

  removeRecipe: async (menuId: string, recipeId: string) => {
    return fetchAPI<MenuDto>(`/api/menus/${menuId}/recipes/${recipeId}`, {
      method: 'DELETE',
    });
  },
};
