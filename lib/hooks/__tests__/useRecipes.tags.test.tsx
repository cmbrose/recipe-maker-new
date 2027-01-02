/**
 * @jest-environment jsdom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { recipeApi } from '@/lib/api/client';
import { recipeKeys, useCreateRecipe, useCreateRecipeFromUrl, useDeleteRecipe, useDeleteTag, useTags, useUpdateRecipe } from '../useRecipes';
import { menuKeys } from '../useMenus';

jest.mock('@/lib/api/client', () => ({
  recipeApi: { create: jest.fn(), update: jest.fn(), delete: jest.fn(), createFromUrl: jest.fn(), deleteTag: jest.fn(), getTags: jest.fn() },
}));

it('invalidates cached suggestions after all recipe mutations, including delete', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => ({
    create: useCreateRecipe(),
    update: useUpdateRecipe(),
    remove: useDeleteRecipe(),
    import: useCreateRecipeFromUrl(),
  }), { wrapper });
  await act(async () => {
    await result.current.create.mutateAsync({ name: 'Soup', ingredients: [], directions: [], sourceKind: 'manual' });
    await result.current.update.mutateAsync({ id: 'id', data: { tags: ['soup'] } });
    await result.current.remove.mutateAsync('id');
    await result.current.import.mutateAsync('https://example.com');
  });

  expect(recipeApi.delete).toHaveBeenCalledWith('id');
  expect(invalidate.mock.calls.filter(([options]) => options?.queryKey?.join('/') === recipeKeys.tags().join('/'))).toHaveLength(4);
});

it.each(['create', 'update'] as const)('refreshes tags after a failed recipe %s that may have registered tags', async operation => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  jest.mocked(recipeApi.getTags).mockResolvedValueOnce(['old']).mockResolvedValueOnce(['old', 'new']);
  jest.mocked(recipeApi[operation]).mockRejectedValueOnce(new Error('recipe write failed'));
  const { result } = renderHook(() => ({
    tags: useTags(),
    create: useCreateRecipe(),
    update: useUpdateRecipe(),
  }), { wrapper });
  await waitFor(() => expect(result.current.tags.data).toEqual(['old']));
  await act(async () => {
    const request = operation === 'create'
      ? result.current.create.mutateAsync({ name: 'Soup', ingredients: [], directions: [], sourceKind: 'manual', tags: ['new'] })
      : result.current.update.mutateAsync({ id: 'id', data: { tags: ['new'] } });
    await expect(request).rejects.toThrow('recipe write failed');
  });
  await waitFor(() => expect(result.current.tags.data).toEqual(['old', 'new']));
});

it('invalidates recipes, tags and menus even when tag deletion partially fails', async () => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  jest.mocked(recipeApi.deleteTag).mockRejectedValueOnce(new Error('partial failure'));
  const { result } = renderHook(() => useDeleteTag(), { wrapper });
  await act(async () => { await expect(result.current.mutateAsync('tag')).rejects.toThrow('partial failure'); });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: recipeKeys.all });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: menuKeys.all });
});
