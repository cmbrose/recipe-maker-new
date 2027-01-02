'use client';

import { useState } from 'react';
import { AuthButton } from '@/components/auth/AuthButton';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export function TagList({ tags, onDelete }: { tags: string[]; onDelete: (tag: string) => Promise<void> }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    if (selected === null || pending) return;
    setPending(true);
    setError(null);
    try {
      await onDelete(selected);
      setSelected(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Tag deletion failed.');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      {tags.length === 0 ? <p className="text-muted-foreground">No tags yet.</p> : (
        <ul className="divide-y rounded-lg border">
          {tags.map(tag => (
            <li key={tag} className="flex items-center justify-between gap-4 p-4">
              <span className="min-w-0 break-words">{tag}</span>
              <AuthButton type="button" variant="outline" aria-label={`Delete ${tag}`} onClick={() => { setError(null); setSelected(tag); }}>
                Delete
              </AuthButton>
            </li>
          ))}
        </ul>
      )}
      <AlertDialog open={selected !== null} onOpenChange={open => { if (!open && !pending) setSelected(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete tag {selected}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the tag and removes it from every recipe that uses it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p role="alert" className="text-sm text-destructive">Deletion failed and some recipes may already have changed: {error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={pending} onClick={event => { event.preventDefault(); void remove(); }}>
              {pending ? 'Deleting...' : 'Delete tag'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
