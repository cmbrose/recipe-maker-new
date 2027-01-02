/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TagList } from '../TagList';

jest.mock('@/components/auth/AuthButton', () => ({
  AuthButton: ({ children, ...props }: React.ComponentProps<'button'>) => <button {...props}>{children}</button>,
}));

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
