/** @jest-environment jsdom */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import EditRecipePage from '@/app/recipes/[id]/edit/page';
import NewRecipePage from '@/app/recipes/new/page';
import EditMenuPage from '@/app/menus/[id]/edit/page';
import NewMenuPage from '@/app/menus/new/page';
import { CreateFromUrl } from '@/components/recipes/CreateFromUrl';
import { menuApi, recipeApi } from '@/lib/api/client';
import { menuKeys } from '@/lib/hooks/useMenus';
import { recipeKeys } from '@/lib/hooks/useRecipes';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated' }),
  signIn: jest.fn(),
}));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/auth/RequireAuth', () => ({ RequireAuth: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/recipes/RecipeEditor', () => ({
  RecipeEditor: ({ onSave, onDelete }: { onSave: (data: object) => Promise<void>; onDelete?: () => Promise<void> }) => (
    <div>
      <button onClick={() => void onSave({ name: 'Updated', ingredientGroups: [], directions: [], tags: [], notes: [] })}>Save recipe</button>
      {onDelete && <button onClick={() => void onDelete()}>Delete recipe</button>}
    </div>
  ),
}));
jest.mock('@/components/menus/MenuEditor', () => ({
  MenuEditor: ({ onSave, onDelete }: { onSave: (data: object) => Promise<void>; onDelete?: () => Promise<void> }) => (
    <div>
      <button onClick={() => void onSave({ name: 'Updated', recipeIds: [] })}>Save menu</button>
      {onDelete && <button onClick={() => void onDelete()}>Delete menu</button>}
    </div>
  ),
}));

const id = 'a'.repeat(24);
const recipe = {
  id, name: 'Original', ingredients: [], directions: [], tags: [], notes: [],
  sourceKind: 'manual' as const, createdAt: new Date(), updatedAt: new Date(),
};
const menu = { id, name: 'Menu', recipeIds: [id], recipes: [recipe], createdAt: new Date(), updatedAt: new Date() };

async function setup(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(recipeKeys.detail(id), recipe);
  client.setQueryData(recipeKeys.list(), { recipes: [recipe], page: 1, total: 1, limit: 20, totalPages: 1 });
  client.setQueryData(recipeKeys.infinite(), { pages: [], pageParams: [] });
  client.setQueryData(menuKeys.detail(id), menu);
  client.setQueryData(menuKeys.list(), [menu]);
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  await act(async () => {
    render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  });
  return { client, invalidate };
}

beforeEach(() => {
  jest.restoreAllMocks();
  mockPush.mockReset();
});

it.each(['save', 'delete'] as const)('recipe edit %s invalidates recipe and menu caches', async action => {
  jest.spyOn(recipeApi, 'update').mockResolvedValue(recipe);
  jest.spyOn(recipeApi, 'delete').mockResolvedValue(undefined);
  const { client, invalidate } = await setup(<EditRecipePage params={Promise.resolve({ id })} />);
  fireEvent.click(await screen.findByText(action === 'save' ? 'Save recipe' : 'Delete recipe'));
  await waitFor(() => expect(mockPush).toHaveBeenCalled());
  expect(invalidate).toHaveBeenCalledWith({ queryKey: recipeKeys.detail(id) });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: recipeKeys.lists() });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: menuKeys.all });
  expect(client.getQueryState(recipeKeys.list())?.isInvalidated).toBe(true);
  expect(client.getQueryState(recipeKeys.infinite())?.isInvalidated).toBe(true);
  expect(client.getQueryState(menuKeys.detail(id))?.isInvalidated).toBe(true);
});

it('recipe creation invalidates all list variants', async () => {
  jest.spyOn(recipeApi, 'create').mockResolvedValue(recipe);
  const { invalidate } = await setup(<NewRecipePage />);
  fireEvent.click(screen.getByText('Save recipe'));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(`/recipes/${id}`));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: recipeKeys.lists() });
});

it.each(['save', 'delete'] as const)('menu edit %s updates canonical caches', async action => {
  jest.spyOn(menuApi, 'update').mockResolvedValue(menu);
  jest.spyOn(menuApi, 'delete').mockResolvedValue(undefined);
  const { client, invalidate } = await setup(<EditMenuPage params={Promise.resolve({ id })} />);
  fireEvent.click(await screen.findByText(action === 'save' ? 'Save menu' : 'Delete menu'));
  await waitFor(() => expect(mockPush).toHaveBeenCalled());
  expect(invalidate).toHaveBeenCalledWith({ queryKey: menuKeys.lists() });
  if (action === 'save') {
    expect(invalidate).toHaveBeenCalledWith({ queryKey: menuKeys.detail(id) });
  } else {
    expect(client.getQueryData(menuKeys.detail(id))).toBeUndefined();
  }
});

it('menu creation invalidates the canonical list', async () => {
  jest.spyOn(menuApi, 'create').mockResolvedValue(menu);
  const { invalidate } = await setup(<NewMenuPage />);
  fireEvent.click(screen.getByText('Save menu'));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(`/menus/${id}`));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: menuKeys.lists() });
});

it('URL import uses the shared mutation and invalidates recipe lists', async () => {
  jest.spyOn(recipeApi, 'createFromUrl').mockResolvedValue(recipe);
  const { invalidate } = await setup(<CreateFromUrl initialUrl="https://example.com/recipe" />);
  fireEvent.click(screen.getByRole('button', { name: 'Import Recipe' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(`/recipes/${id}`));
  expect(recipeApi.createFromUrl).toHaveBeenCalledWith('https://example.com/recipe');
  expect(invalidate).toHaveBeenCalledWith({ queryKey: recipeKeys.lists() });
});

it('does not invalidate or navigate when URL import fails', async () => {
  jest.spyOn(recipeApi, 'createFromUrl').mockRejectedValue(new Error('Import failed'));
  const { invalidate } = await setup(<CreateFromUrl initialUrl="https://example.com/recipe" />);
  fireEvent.click(screen.getByRole('button', { name: 'Import Recipe' }));
  expect(await screen.findByText('Import failed')).toBeInTheDocument();
  expect(mockPush).not.toHaveBeenCalled();
  expect(invalidate).not.toHaveBeenCalled();
});
