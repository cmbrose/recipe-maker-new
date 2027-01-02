/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MenuEditor } from '../MenuEditor';
import { useInfiniteRecipes } from '@/lib/hooks/useRecipes';
import type { MenuWithRecipes } from '@/types/menu';
import type { Recipe } from '@/types/recipe';

jest.mock('@/lib/hooks/useRecipes', () => ({ useInfiniteRecipes: jest.fn() }));

it('removes unavailable recipe references and saves the remaining menu recipes', async () => {
  const id = 'a'.repeat(24);
  const missing = 'b'.repeat(24);
  const recipe: Recipe = {
    id,
    name: 'Lentil Soup',
    ingredients: [{ ingredients: ['1 cup lentils', '4 cups vegetable stock'] }],
    directions: ['Simmer until the lentils are tender.'],
    tags: ['vegetarian'],
    notes: ['Serve warm'],
    sourceKind: 'manual',
    createdAt: new Date('2024-01-01T00:00:00.000Z'), updatedAt: new Date('2024-01-01T00:00:00.000Z'),
  };
  const menu: MenuWithRecipes = {
    id: 'c'.repeat(24),
    name: 'Dinner',
    recipeIds: [id, missing],
    recipes: [recipe],
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
  };
  const onSave = jest.fn().mockResolvedValue(undefined);
  jest.mocked(useInfiniteRecipes).mockReturnValue({} as ReturnType<typeof useInfiniteRecipes>);
  render(<MenuEditor menu={menu} recipes={[recipe]} onSave={onSave} />);

  expect(screen.getByText('Lentil Soup')).toBeInTheDocument();
  expect(screen.getByText(`Unavailable recipe (${missing})`)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: `Remove unavailable recipe ${missing}` }));
  expect(screen.queryByText(`Unavailable recipe (${missing})`)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Update Menu' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ name: 'Dinner', recipeIds: [id] }));
});
