import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { recipeApi } from '@/lib/api/client';
import type { RecipeFilters, CreateRecipeInput, RecipeChanges } from '@/types/recipe';
import { normalizeRecipeFilters } from '@/lib/utils/recipe-filters';
import { menuKeys } from '@/lib/hooks/useMenus';

// Query keys
export const recipeKeys = {
  all: ['recipes'] as const,
  lists: () => [...recipeKeys.all, 'list'] as const,
  list: (filters: RecipeFilters = {}) => [...recipeKeys.lists(), normalizeRecipeFilters(filters)] as const,
  infinite: (filters: RecipeFilters = {}) => [...recipeKeys.lists(), 'infinite', normalizeRecipeFilters(filters)] as const,
  details: () => [...recipeKeys.all, 'detail'] as const,
  detail: (id: string) => [...recipeKeys.details(), id] as const,
  tags: () => [...recipeKeys.all, 'tags'] as const,
};

// Queries
export function useTags() {
  return useQuery({
    queryKey: recipeKeys.tags(),
    queryFn: recipeApi.getTags,
    staleTime: 5 * 60 * 1000,
  });
}

export function useDeleteTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recipeApi.deleteTag,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: recipeKeys.all }),
        queryClient.invalidateQueries({ queryKey: menuKeys.all }),
      ]);
    },
  });
}

export function useRecipes(filters: RecipeFilters = {}) {
  return useQuery({
    queryKey: recipeKeys.list(filters),
    queryFn: () => recipeApi.list(filters),
  });
}

export function useInfiniteRecipes(filters: RecipeFilters = {}, limit = 20, enabled = true) {
  return useInfiniteQuery({
    queryKey: recipeKeys.infinite({ ...filters, limit }),
    enabled,
    queryFn: ({ pageParam }: { pageParam: number }) =>
      recipeApi.list({ ...filters, page: pageParam, limit }),
    getNextPageParam: (lastPage) => {
      // Use the page info from the API response
      if (lastPage.page < lastPage.totalPages) {
        return lastPage.page + 1;
      }
      return undefined;
    },
    initialPageParam: 1,
  });
}

export function useRecipe(id: string) {
  return useQuery({
    queryKey: recipeKeys.detail(id),
    queryFn: () => recipeApi.get(id),
    enabled: !!id,
  });
}

// Mutations
export function useCreateRecipe() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateRecipeInput) => recipeApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recipeKeys.lists() });
      queryClient.invalidateQueries({ queryKey: recipeKeys.tags() });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: recipeKeys.tags() });
    },
  });
}

export function useUpdateRecipe() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: RecipeChanges }) =>
      recipeApi.update(id, data),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: recipeKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: recipeKeys.lists() });
      queryClient.invalidateQueries({ queryKey: recipeKeys.tags() });
      queryClient.invalidateQueries({ queryKey: menuKeys.all });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: recipeKeys.tags() });
    },
  });
}

export function useDeleteRecipe() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => recipeApi.delete(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: recipeKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: recipeKeys.lists() });
      queryClient.invalidateQueries({ queryKey: recipeKeys.tags() });
      queryClient.invalidateQueries({ queryKey: menuKeys.all });
    },
  });
}

export function useCreateRecipeFromUrl() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (url: string) => recipeApi.createFromUrl(url),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recipeKeys.lists() });
      queryClient.invalidateQueries({ queryKey: recipeKeys.tags() });
    },
  });
}
