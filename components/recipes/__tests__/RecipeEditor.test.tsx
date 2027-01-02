/**
 * @jest-environment jsdom
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { RecipeEditor } from '../RecipeEditor';
import type { Recipe } from '@/types/recipe';

jest.mock('@/lib/hooks/useRecipes', () => ({
  useTags: () => ({ data: ['dinner', 'dessert', 'quick'], isError: false }),
}));

const existingRecipe: Recipe = {
  id: 'a'.repeat(24),
  name: 'Soup',
  ingredients: [{ ingredients: ['Water', 'Salt'] }],
  directions: ['Mix', 'Boil'],
  notes: ['Serve warm', 'Add pepper'],
  tags: [],
  sourceKind: 'manual',
  createdAt: new Date('2024-01-01T00:00:00.000Z'),
  updatedAt: new Date('2024-01-01T00:00:00.000Z'),
};

it('expands, removes and submits ingredient, direction and note lists without losing focus or values', async () => {
  const onSave = jest.fn().mockResolvedValue(undefined);
  render(<RecipeEditor recipe={existingRecipe} onSave={onSave} />);

  const ingredients = await screen.findAllByPlaceholderText('e.g., 2 cups flour');
  expect(ingredients).toHaveLength(3);
  expect(screen.getAllByPlaceholderText('Describe this step...')).toHaveLength(3);
  expect(screen.getAllByPlaceholderText('Add a note...')).toHaveLength(3);

  act(() => ingredients[2].focus());
  fireEvent.change(ingredients[2], { target: { value: 'Pepper' } });
  await waitFor(() => expect(screen.getAllByPlaceholderText('e.g., 2 cups flour')).toHaveLength(4));
  expect(ingredients[2]).toHaveFocus();

  fireEvent.click(screen.getByRole('button', { name: 'Remove ingredient 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove direction 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove note 1' }));
  expect(screen.getAllByPlaceholderText('e.g., 2 cups flour').map(input => (input as HTMLInputElement).value)).toEqual(['Salt', 'Pepper', '']);
  expect(screen.getAllByPlaceholderText('Describe this step...').map(input => (input as HTMLTextAreaElement).value)).toEqual(['Boil', '']);
  expect(screen.getAllByPlaceholderText('Add a note...').map(input => (input as HTMLInputElement).value)).toEqual(['Add pepper', '']);

  const lastDirection = screen.getAllByPlaceholderText('Describe this step...')[1];
  act(() => lastDirection.focus());
  fireEvent.change(lastDirection, { target: { value: 'Serve' } });
  await waitFor(() => expect(screen.getAllByPlaceholderText('Describe this step...')).toHaveLength(3));
  expect(lastDirection).toHaveFocus();
  const lastNote = screen.getAllByPlaceholderText('Add a note...')[1];
  act(() => lastNote.focus());
  fireEvent.change(lastNote, { target: { value: 'Enjoy' } });
  await waitFor(() => expect(screen.getAllByPlaceholderText('Add a note...')).toHaveLength(3));
  expect(lastNote).toHaveFocus();

  fireEvent.click(screen.getByRole('button', { name: 'Update Recipe' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
    ingredientGroups: [{ ingredients: ['Salt', 'Pepper'] }],
    directions: ['Boil', 'Serve'],
    notes: ['Add pepper', 'Enjoy'],
  })));
});

it('keeps remaining ingredient groups editable after removing another group', async () => {
  const onSave = jest.fn().mockResolvedValue(undefined);
  const recipe = {
    ...existingRecipe,
    ingredients: [
      { name: 'First', ingredients: ['Water'] },
      { name: 'Second', ingredients: ['Salt'] },
    ],
  };
  render(<RecipeEditor recipe={recipe} onSave={onSave} />);
  await waitFor(() => expect(screen.getAllByPlaceholderText('e.g., 2 cups flour')).toHaveLength(4));
  fireEvent.click(screen.getByRole('button', { name: 'Remove ingredient group 1' }));
  expect(screen.getByDisplayValue('Second')).toBeInTheDocument();
  fireEvent.change(screen.getByDisplayValue('Salt'), { target: { value: 'Pepper' } });
  fireEvent.change(screen.getAllByPlaceholderText('e.g., 2 cups flour')[1], { target: { value: 'Oil' } });
  await waitFor(() => expect(screen.getAllByPlaceholderText('e.g., 2 cups flour')).toHaveLength(3));
  fireEvent.click(screen.getByRole('button', { name: 'Update Recipe' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
    ingredientGroups: [{ name: 'Second', ingredients: ['Pepper', 'Oil'] }],
  })));
});

it('initializes blank rows when existing lists are empty', async () => {
  render(<RecipeEditor recipe={{ ...existingRecipe, ingredients: [{ ingredients: [] }], directions: [], notes: [] }} onSave={jest.fn()} />);
  await waitFor(() => {
    expect(screen.getAllByPlaceholderText('e.g., 2 cups flour')).toHaveLength(1);
    expect(screen.getAllByPlaceholderText('Describe this step...')).toHaveLength(1);
    expect(screen.getAllByPlaceholderText('Add a note...')).toHaveLength(1);
  });
});

it('selects suggested tags with keyboard and mouse and saves them', async () => {
  const onSave = jest.fn().mockResolvedValue(undefined);
  render(<RecipeEditor recipe={existingRecipe} onSave={onSave} />);
  const input = screen.getByRole('combobox', { name: 'Add a tag' });
  fireEvent.focus(input);
  expect(screen.queryByRole('link', { name: 'View all tags' })).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: 'no matches' } });
  expect(screen.queryByRole('listbox', { name: 'Tag suggestions' })).not.toBeInTheDocument();
  expect(input).toHaveAttribute('aria-expanded', 'false');
  fireEvent.change(input, { target: { value: 'din' } });
  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['dinner']);
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.getByRole('button', { name: 'Remove dinner tag' })).toBeInTheDocument();
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: 'dess' } });
  fireEvent.mouseDown(screen.getByRole('option', { name: 'dessert' }));
  fireEvent.click(screen.getByRole('option', { name: 'dessert' }));
  fireEvent.click(screen.getByRole('button', { name: 'Update Recipe' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ tags: ['dinner', 'dessert'] })));
});
