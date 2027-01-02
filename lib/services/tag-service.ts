import { createHash } from 'node:crypto';
import { createDocument, deleteDocument, getDocument, listDocuments, mutateDocument } from '@/lib/db/nosql';
import type { StoredDocument } from '@/lib/db/nosql';
import type { Recipe } from '@/types/recipe';

type TagDocument = StoredDocument & { name: string };
type CatalogMarker = StoredDocument & { kind: 'initialized' };
const markerId = '000000000000000000000000';

function tagId(name: string): string {
  const id = createHash('sha256').update(name, 'utf8').digest('hex').slice(0, 24);
  if (id === markerId) throw new Error('Tag identifier conflicts with catalog marker');
  return id;
}

export async function ensureTags(names: string[]): Promise<void> {
  for (const name of new Set(names)) {
    const id = tagId(name);
    const existing = await getDocument<TagDocument>('Tag', id);
    if (existing) {
      if (existing.name !== name) throw new Error('Tag identifier collision');
      continue;
    }
    try {
      await createDocument<TagDocument>('Tag', { id, name, createdAt: new Date() });
    } catch (error) {
      if ((error as { code?: number }).code !== 409) throw error;
      const concurrent = await getDocument<TagDocument>('Tag', id);
      if (!concurrent || concurrent.name !== name) throw new Error('Tag identifier collision or inconsistent catalog');
    }
  }
}

async function assertInitialized(): Promise<void> {
  const marker = await getDocument<CatalogMarker>('Tag', markerId);
  if (marker?.kind !== 'initialized') throw new Error('Tag catalog has not been initialized');
}

export async function getTagNames(): Promise<string[]> {
  await assertInitialized();
  const tags = await listDocuments<TagDocument>('Tag', { query: 'SELECT * FROM c WHERE IS_DEFINED(c.name)' });
  return tags.map(tag => tag.name).sort();
}

export async function removeTag(name: string): Promise<void> {
  await assertInitialized();
  const id = tagId(name);
  const tag = await getDocument<TagDocument>('Tag', id);
  if (tag && tag.name !== name) throw new Error('Tag identifier collision');
  const recipes = await listDocuments<Recipe>('Recipe', {
    query: 'SELECT * FROM c WHERE ARRAY_CONTAINS(c.tags, @tag)',
    parameters: [{ name: '@tag', value: name }],
  });
  for (const recipe of recipes) {
    await mutateDocument<Recipe>('Recipe', recipe.id, current => ({
      ...current,
      tags: (current.tags || []).filter(tag => tag !== name),
      updatedAt: new Date(),
    }));
  }
  await deleteDocument('Tag', id);
}

export async function backfillTags(): Promise<void> {
  const recipes = await listDocuments<Recipe>('Recipe');
  for (const recipe of recipes) await ensureTags(recipe.tags || []);
  try {
    await createDocument<CatalogMarker>('Tag', { id: markerId, kind: 'initialized', createdAt: new Date() });
  } catch (error) {
    if ((error as { code?: number }).code !== 409) throw error;
    const marker = await getDocument<CatalogMarker>('Tag', markerId);
    if (marker?.kind !== 'initialized') throw new Error('Invalid tag catalog marker');
  }
}
