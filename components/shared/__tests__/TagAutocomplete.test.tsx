/**
 * @jest-environment jsdom
 */
import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useState } from 'react';
import { TagAutocomplete } from '../TagAutocomplete';

const mockUseTags = jest.fn();
jest.mock('@/lib/hooks/useRecipes', () => ({ useTags: () => mockUseTags() }));

function Example({ onCommit }: { onCommit: (value: string) => void }) {
  const [value, setValue] = useState('');
  return <TagAutocomplete value={value} onChange={setValue} onCommit={onCommit} selected={[]} label="Tags" placeholder="Tags" showTagManagement />;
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

it('provides a focusable management link below suggestions and closes after focus leaves', () => {
  render(<Example onCommit={jest.fn()} />);
  const input = screen.getByRole('combobox', { name: 'Tags' });
  act(() => input.focus());
  const link = screen.getByRole('link', { name: 'View all tags' });
  expect(link).toHaveAttribute('href', '/tags');
  expect(within(screen.getByRole('listbox')).getAllByRole('option')).toHaveLength(3);
  expect(screen.getByRole('listbox').compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  act(() => link.focus());
  expect(link).toHaveFocus();
  expect(screen.getByRole('link', { name: 'View all tags' })).toBeInTheDocument();
  act(() => link.blur());
  expect(screen.queryByRole('link', { name: 'View all tags' })).not.toBeInTheDocument();
});

it('offers tag management when no suggestions match or loading fails', () => {
  mockUseTags.mockReturnValue({ data: [], isError: false });
  const { rerender } = render(<Example onCommit={jest.fn()} />);
  const input = screen.getByRole('combobox', { name: 'Tags' });
  fireEvent.focus(input);
  expect(screen.getByRole('link', { name: 'View all tags' })).toHaveAttribute('href', '/tags');
  mockUseTags.mockReturnValue({ isError: true });
  rerender(<Example onCommit={jest.fn()} />);
  expect(screen.getByRole('link', { name: 'View all tags' })).toBeInTheDocument();
});

it('keeps the menu open for pointer activation of the management link', () => {
  render(<Example onCommit={jest.fn()} />);
  const input = screen.getByRole('combobox', { name: 'Tags' });
  act(() => input.focus());
  const link = screen.getByRole('link', { name: 'View all tags' });
  const pointer = createEvent.pointerDown(link, { bubbles: true, cancelable: true, pointerType: 'mouse' });
  const mouse = createEvent.mouseDown(link, { bubbles: true, cancelable: true });
  fireEvent(link, pointer);
  fireEvent(link, mouse);
  expect(pointer.defaultPrevented).toBe(true);
  expect(mouse.defaultPrevented).toBe(true);
  expect(input).toHaveFocus();
  expect(link).toBeInTheDocument();
  expect(link).toHaveAttribute('href', '/tags');
});
