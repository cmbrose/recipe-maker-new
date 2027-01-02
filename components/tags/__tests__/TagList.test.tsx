/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TagList } from '../TagList';
import { parseTagsFromUrl } from '@/lib/utils/tag-url';

jest.mock('@/components/auth/AuthButton', () => ({
  AuthButton: ({ children, ...props }: React.ComponentProps<'button'>) => <button {...props}>{children}</button>,
}));

it('links each tag to its exact recipe filter without nesting the delete button', () => {
  const tag = 'soup, salad & sides';
  render(<TagList tags={[tag]} onDelete={jest.fn()} />);
  const link = screen.getByRole('link', { name: tag });
  const href = link.getAttribute('href');
  expect(href).not.toBeNull();
  const url = new URL(href!, 'https://example.test');
  expect(url.pathname).toBe('/recipes');
  expect(parseTagsFromUrl(url.searchParams)).toEqual([tag]);
  expect(link).not.toContainElement(screen.getByRole('button', { name: `Delete ${tag}` }));
});

it('requires explicit confirmation and reports partial failure', async () => {
  const onDelete = jest.fn().mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(undefined);
  render(<TagList tags={['dinner']} onDelete={onDelete} />);
  fireEvent.click(screen.getByRole('button', { name: 'Delete dinner' }));
  expect(screen.getByText('This permanently deletes the tag and removes it from every recipe that uses it.')).toBeInTheDocument();
  expect(onDelete).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Delete tag' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('some recipes may already have changed: Unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Delete tag' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  expect(onDelete).toHaveBeenCalledTimes(2);
});

it('does not delete when confirmation is cancelled', async () => {
  const onDelete = jest.fn();
  render(<TagList tags={['dinner']} onDelete={onDelete} />);
  fireEvent.click(screen.getByRole('button', { name: 'Delete dinner' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  expect(onDelete).not.toHaveBeenCalled();
});
