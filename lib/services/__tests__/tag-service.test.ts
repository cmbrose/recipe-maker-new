import { createDocument, deleteDocument, getDocument, listDocuments, mutateDocument } from '@/lib/db/nosql';
import { backfillTags, ensureTags, getTagNames, removeTag } from '../tag-service';
import type { Recipe } from '@/types/recipe';

jest.mock('@/lib/db/nosql', () => ({
  createDocument: jest.fn(), deleteDocument: jest.fn(), getDocument: jest.fn(),
  listDocuments: jest.fn(), mutateDocument: jest.fn(),
}));
const create = jest.mocked(createDocument);
const get = jest.mocked(getDocument);
const list = jest.mocked(listDocuments);
const mutate = jest.mocked(mutateDocument);
const remove = jest.mocked(deleteDocument);
const date = new Date('2024-01-01');
const recipe: Recipe = {
  id: '1'.repeat(24),
  name: 'Soup',
  tags: ['old', 'keep'],
  notes: [],
  ingredients: [{ ingredients: ['1 cup lentils'] }],
  directions: ['Simmer until tender.'],
  sourceKind: 'manual',
  createdAt: date,
  updatedAt: date,
};

beforeEach(() => jest.resetAllMocks());

it('registers distinct tags and verifies concurrent inserts', async () => {
  await ensureTags(['Dinner', 'dinner', 'Dinner']);
  expect(create).toHaveBeenCalledTimes(2);
  const first = create.mock.calls[0][1];
  create.mockRejectedValue({ code: 409 });
  const concurrent = { ...first, name: 'Dinner' };
  get.mockResolvedValueOnce(null).mockResolvedValueOnce(concurrent);
  await ensureTags(['Dinner']);
  const collision = { ...first, name: 'different' };
  get.mockResolvedValue(collision);
  await expect(ensureTags(['Dinner'])).rejects.toThrow('collision');
});

it('reads retained tags and fails clearly before initialization', async () => {
  get.mockResolvedValue(null);
  await expect(getTagNames()).rejects.toThrow('not been initialized');
  const marker = { id: '0'.repeat(24), kind: 'initialized', createdAt: date };
  get.mockResolvedValue(marker);
  const tags = [{ id: '2'.repeat(24), name: 'unused', createdAt: date }];
  list.mockResolvedValue(tags);
  expect(await getTagNames()).toEqual(['unused']);
  expect(list).toHaveBeenCalledWith('Tag', expect.anything());
});

it('removes a tag from matching recipes without losing concurrent edits, then removes the catalog entry', async () => {
  const marker = { id: '0'.repeat(24), kind: 'initialized', createdAt: date };
  get.mockResolvedValueOnce(marker).mockResolvedValueOnce(null);
  list.mockResolvedValue([recipe]);
  const concurrentRecipe: Recipe = { ...recipe, name: 'Concurrent edit', tags: ['old', 'new'] };
  mutate.mockImplementation(async (_collection, _id, fn) => fn(concurrentRecipe));
  await removeTag('old');
  const result = await mutate.mock.results[0].value;
  expect(result).toMatchObject({ name: 'Concurrent edit', tags: ['new'] });
  expect(remove).toHaveBeenCalledWith('Tag', expect.any(String));
  expect(mutate.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0]);
  expect(list).toHaveBeenCalledWith('Recipe', expect.objectContaining({ parameters: [{ name: '@tag', value: 'old' }] }));
});

it('preserves the catalog entry on partial failure so deletion can be retried', async () => {
  const marker = { id: '0'.repeat(24), kind: 'initialized', createdAt: date };
  get.mockResolvedValueOnce(marker).mockResolvedValueOnce(null).mockResolvedValueOnce(marker).mockResolvedValueOnce(null);
  list.mockResolvedValue([recipe]);
  mutate.mockRejectedValueOnce(new Error('unavailable')).mockImplementation(async (_collection, _id, fn) => fn(recipe));
  await expect(removeTag('old')).rejects.toThrow('unavailable');
  expect(remove).not.toHaveBeenCalled();
  await removeTag('old');
  expect(remove).toHaveBeenCalledTimes(1);
});

it('only marks backfill complete after all recipes have been processed', async () => {
  list.mockResolvedValue([recipe]);
  create.mockRejectedValueOnce(new Error('unavailable'));
  await expect(backfillTags()).rejects.toThrow('unavailable');
  create.mockReset();
  await backfillTags();
  expect(create.mock.lastCall?.[1]).toMatchObject({ kind: 'initialized' });
});
