/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useState } from 'react';
import { RecipeSearch } from '../RecipeSearch';
import type { RecipeFilters } from '@/types/recipe';

jest.mock('@/lib/hooks/useRecipes', () => ({
  useTags: () => ({ data: ['dinner', 'dessert', 'quick'], isError: false }),
}));

function Search() {
  const [filters, setFilters] = useState<RecipeFilters>({});
  return <RecipeSearch filters={filters} onFiltersChange={setFilters} />;
}

it('filters suggestions, selects with mouse and keyboard, and removes tags', () => {
  render(<Search />);
  const input = screen.getByRole('combobox', { name: 'Add tags to filter' });
  fireEvent.focus(input);
  expect(screen.getByRole('link', { name: 'View all tags' })).toHaveAttribute('href', '/tags');
  fireEvent.change(input, { target: { value: 'de' } });
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map(option => option.textContent)).toEqual(['dessert']);
  fireEvent.pointerDown(screen.getByRole('option', { name: 'dessert' }), { pointerType: 'touch' });
  fireEvent.mouseDown(screen.getByRole('option', { name: 'dessert' }));
  fireEvent.click(screen.getByRole('option', { name: 'dessert' }));
  expect(screen.getByRole('button', { name: 'Remove dessert filter' })).toBeInTheDocument();
  fireEvent.focus(input);
  expect(screen.queryByRole('option', { name: 'dessert' })).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: 'din' } });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.getByRole('button', { name: 'Remove dinner filter' })).toBeInTheDocument();
  fireEvent.keyDown(input, { key: 'Backspace' });
  expect(screen.queryByRole('button', { name: 'Remove dinner filter' })).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: 'custom' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.getByRole('button', { name: 'Remove custom filter' })).toBeInTheDocument();
});
