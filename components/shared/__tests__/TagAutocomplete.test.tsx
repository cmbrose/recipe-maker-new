/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useState } from 'react';
import { TagAutocomplete } from '../TagAutocomplete';

const mockUseTags = jest.fn();
jest.mock('@/lib/hooks/useRecipes', () => ({ useTags: () => mockUseTags() }));

function Example({ onCommit }: { onCommit: (value: string) => void }) {
  const [value, setValue] = useState('');
  return <TagAutocomplete value={value} onChange={setValue} onCommit={onCommit} selected={[]} label="Tags" placeholder="Tags" />;
}

beforeEach(() => mockUseTags.mockReturnValue({ data: ['Dinner', 'dips', 'dessert'], isError: false }));

it('navigates with arrows, closes with Escape, and does not commit composing text', () => {
  const onCommit = jest.fn();
  render(<Example onCommit={onCommit} />);
  const input = screen.getByRole('combobox', { name: 'Tags' });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: 'DI' } });
  fireEvent.keyDown(input, { key: 'ArrowUp' });
  expect(screen.getByRole('option', { name: 'dips' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(input).toHaveAttribute('aria-expanded', 'false');
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  expect(onCommit).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onCommit).toHaveBeenCalledWith('Dinner');
});

it('reports failed suggestions while allowing manual entry', () => {
  mockUseTags.mockReturnValue({ isError: true });
  const onCommit = jest.fn();
  render(<Example onCommit={onCommit} />);
  expect(screen.getByRole('status')).toHaveTextContent('Tag suggestions are unavailable');
  const input = screen.getByRole('combobox', { name: 'Tags' });
  fireEvent.change(input, { target: { value: 'new tag' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onCommit).toHaveBeenCalledWith('new tag');
});
