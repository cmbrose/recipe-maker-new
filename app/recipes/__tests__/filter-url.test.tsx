/** @jest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import RecipesPage from '../page';
import type { RecipeFilters } from '@/types/recipe';

const mockPush = jest.fn();
const mockParams = new URLSearchParams('tags=quick,dinner&sort=invalid&sourceKind=manual');
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/recipes',
  useSearchParams: () => mockParams,
}));
jest.mock('@/lib/hooks/useRecipes', () => ({
  recipeKeys: { lists: () => ['recipes', 'list'] },
  useInfiniteRecipes: () => ({ data: { pages: [] } }),
}));
jest.mock('@/components/recipes/RecipeList', () => ({ RecipeList: () => null }));
jest.mock('@/components/auth/AuthButton', () => ({ AuthButton: () => null }));
jest.mock('@/components/recipes/RecipeSearch', () => ({
  RecipeSearch: ({ filters, onFiltersChange }: { filters: RecipeFilters; onFiltersChange: (filters: RecipeFilters) => void }) => (
    <div>
      <output>{JSON.stringify(filters)}</output>
      <button onClick={() => onFiltersChange({ ...filters, tags: ['salt, pepper', 'dinner'] })}>Change tags</button>
    </div>
  ),
}));

it('validates and serializes URL filters consistently on the recipe page', async () => {
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><RecipesPage /></QueryClientProvider>);
  expect(await screen.findByText('{"tags":["dinner","quick"],"sourceKind":"manual","sort":"viewed-desc"}')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Change tags'));
  const url = new URL(mockPush.mock.calls[0][0], 'https://example.test');
  expect(url.searchParams.get('tag')).toBe('salt, pepper');
  expect(url.searchParams.get('tags')).toBe('dinner');
  expect(url.searchParams.get('sourceKind')).toBe('manual');
  expect(url.searchParams.has('sort')).toBe(false);
});
