import { canonicalize, checksum, snapshot, names } from '../backup-nosql';
import { validateRestore } from '../restore-nosql-backup';

type RecipeFixture = {
  id: string;
  name: string;
  ingredients: Array<{ name?: string; ingredients: string[] }>;
  sourceKind: 'url' | 'manual';
};

const recipeA: RecipeFixture = {
  id: '507f1f77bcf86cd799439011',
  name: 'Black bean tacos',
  ingredients: [{ name: 'For the filling', ingredients: ['black beans', 'lime'] }],
  sourceKind: 'manual',
};
const recipeB: RecipeFixture = {
  id: '507f1f77bcf86cd799439012',
  name: 'Citrus salad',
  ingredients: [{ ingredients: ['orange', 'fennel'] }],
  sourceKind: 'url',
};

it('produces stable canonical JSON while preserving ingredient array order', () => {
  expect(names).toContain('Tag');
  expect(canonicalize({ z: 1, a: [recipeA, recipeB] })).toEqual({
    a: [recipeA, recipeB],
    z: 1,
  });
  expect(checksum('x')).toHaveLength(64);
});

it('creates a restore snapshot with sorted recipe IDs and no Cosmos metadata', async () => {
  const db = {
    container: () => ({
      items: {
        query: () => ({
          fetchAll: async () => ({
            resources: [
              { ...recipeB, _etag: 'system-generated', _attachments: 'hidden' },
              { ...recipeA, _rid: 'system-generated', _ts: 123 },
            ],
          }),
        }),
      },
    }),
  };

  expect(await snapshot(db, 'Recipe')).toEqual({
    content: `${JSON.stringify(canonicalize([recipeA, recipeB]))}\n`,
    count: 2,
  });
});

it('rejects snapshots with duplicate or invalid document IDs', async () => {
  const db = (resources: object[]) => ({
    container: () => ({ items: { query: () => ({ fetchAll: async () => ({ resources }) }) } }),
  });

  await expect(snapshot(db([{ id: 'not-a-cosmos-id' }]), 'Recipe')).rejects.toThrow('Invalid or duplicate document ID');
  await expect(snapshot(db([{ id: recipeA.id }, { id: recipeA.id }]), 'Recipe')).rejects.toThrow('Invalid or duplicate document ID');
});

it('allows production backups only in isolated restore databases', () => {
  expect(() => validateRestore('recipe-maker', 'recipe-maker-restore-drill')).not.toThrow();
  expect(() => validateRestore('recipe-maker-cutover-abc123', 'recipe-maker-restore-abc123')).not.toThrow();
  expect(() => validateRestore('recipe-maker-cutover-abc123', 'recipe-maker-cutover-abc123')).toThrow();
  expect(() => validateRestore('unexpected', 'recipe-maker-restore-abc123')).toThrow();
});
