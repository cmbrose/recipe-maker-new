/** @jest-environment jsdom */

import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { menuApi, recipeApi } from '@/lib/api/client';
import { useCreateMenu, useMenus } from '@/lib/hooks/useMenus';
import { useInfiniteRecipes } from '@/lib/hooks/useRecipes';
import type { Menu } from '@/types/menu';
import type { Recipe, RecipeListResult } from '@/types/recipe';

const createdAt = new Date('2024-01-15T12:00:00.000Z');

function makeRecipe(id: string, name: string): Recipe {
  return {
    id,
    name,
    ingredients: [{ name: 'Main', ingredients: ['1 cup beans'] }],
    directions: ['Simmer until tender.'],
    sourceKind: 'manual',
    tags: ['dinner'],
    notes: [],
    createdAt,
    updatedAt: createdAt,
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

afterEach(() => {
  jest.restoreAllMocks();
});

it('refetches the menu list after creating a menu', async () => {
  const menu: Menu = {
    id: 'a'.repeat(24),
    name: 'Weeknight dinners',
    recipeIds: [],
    createdAt,
    updatedAt: createdAt,
  };
  const createdMenu: Menu = {
    id: 'b'.repeat(24),
    name: 'Friday dinner',
    recipeIds: [],
    createdAt,
    updatedAt: createdAt,
  };
  const listMenus = jest.spyOn(menuApi, 'list')
    .mockResolvedValueOnce([menu])
    .mockResolvedValueOnce([menu, createdMenu]);
  const createMenu = jest.spyOn(menuApi, 'create').mockResolvedValue(createdMenu);
  const client = makeQueryClient();
  const { result } = renderHook(
    () => ({ menus: useMenus(), createMenu: useCreateMenu() }),
    { wrapper: createWrapper(client) },
  );

  await waitFor(() => expect(result.current.menus.data).toEqual([menu]));
  await act(async () => {
    await result.current.createMenu.mutateAsync({ name: 'Friday dinner' });
  });

  expect(createMenu).toHaveBeenCalledWith({ name: 'Friday dinner' });
  expect(listMenus).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(result.current.menus.data).toEqual([menu, createdMenu]));
});

it('loads recipe pages until the last page', async () => {
  const firstRecipe = makeRecipe('c'.repeat(24), 'Bean soup');
  const secondRecipe = makeRecipe('d'.repeat(24), 'Roasted vegetables');
  const listRecipes = jest.spyOn(recipeApi, 'list').mockImplementation(async (filters) => {
    const result: RecipeListResult = filters?.page === 1
      ? { recipes: [firstRecipe], total: 2, page: 1, limit: 1, totalPages: 2 }
      : { recipes: [secondRecipe], total: 2, page: 2, limit: 1, totalPages: 2 };
    return result;
  });
  const client = makeQueryClient();
  const { result } = renderHook(
    () => useInfiniteRecipes({}, 1),
    { wrapper: createWrapper(client) },
  );

  await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
  await act(async () => {
    await result.current.fetchNextPage();
  });

  await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
  expect(result.current.data?.pages.flatMap((page) => page.recipes)).toEqual([firstRecipe, secondRecipe]);
  expect(result.current.hasNextPage).toBe(false);
  expect(listRecipes).toHaveBeenNthCalledWith(1, { page: 1, limit: 1 });
  expect(listRecipes).toHaveBeenNthCalledWith(2, { page: 2, limit: 1 });
});
