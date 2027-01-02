import { renderToStaticMarkup } from 'react-dom/server';
import { MenuEditor } from '../MenuEditor';
import { useInfiniteRecipes } from '@/lib/hooks/useRecipes';
import type { MenuWithRecipesDto } from '@/types/menu';
import type { RecipeDto } from '@/types/recipe';

jest.mock('@/lib/hooks/useRecipes', () => ({ useInfiniteRecipes: jest.fn() }));

it('shows populated menu recipes and preserves unavailable entries', () => {
  const id = 'a'.repeat(24);
  const missing = 'b'.repeat(24);
  const menu: MenuWithRecipesDto = { id: 'c'.repeat(24), name: 'Dinner', recipeIds: [id, missing], recipes: [], createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z' };
  const recipe: RecipeDto = {
    id, name: 'Soup', ingredients: [], directions: [], tags: [], notes: [], sourceKind: 'manual',
    createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z',
  };
  jest.mocked(useInfiniteRecipes).mockReturnValue({} as ReturnType<typeof useInfiniteRecipes>);
  const html = renderToStaticMarkup(<MenuEditor menu={menu} recipes={[recipe]} onSave={async () => {}} />);
  expect(html).toContain('Soup');
  expect(html).toContain(`Unavailable recipe (${missing})`);
  expect(html).toContain(`Remove unavailable recipe ${missing}`);
});
