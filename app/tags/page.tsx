'use client';

import { TagList } from '@/components/tags/TagList';
import { useDeleteTag, useTags } from '@/lib/hooks/useRecipes';

export default function TagsPage() {
  const { data: tags, isLoading, error } = useTags();
  const deletion = useDeleteTag();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Tags</h1>
        <p className="text-muted-foreground">Tags remain available until deleted.</p>
      </div>
      {isLoading && <p>Loading tags...</p>}
      {error && <p role="alert" className="text-destructive">Error loading tags: {error.message}</p>}
      {tags && <TagList tags={tags} onDelete={async tag => { await deletion.mutateAsync(tag); }} />}
    </div>
  );
}
