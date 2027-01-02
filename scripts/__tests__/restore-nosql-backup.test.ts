import { checksum } from '../backup-nosql';
import { backupCollections, insertVerified, pendingRecords, verifyBackup } from '../restore-nosql-backup';

type RecipeFixture = {
  id: string;
  name: string;
  ingredients: Array<{ name?: string; ingredients: string[] }>;
  directions: string[];
  sourceKind: 'url' | 'manual';
  tags: string[];
};

const recipeA: RecipeFixture = {
  id: '507f1f77bcf86cd799439011',
  name: 'Black bean tacos',
  ingredients: [{ name: 'For the filling', ingredients: ['black beans', 'lime'] }],
  directions: ['Warm the tortillas.', 'Fill and serve.'],
  sourceKind: 'manual',
  tags: ['dinner'],
};
const recipeB: RecipeFixture = {
  id: '507f1f77bcf86cd799439012',
  name: 'Citrus salad',
  ingredients: [{ ingredients: ['orange', 'fennel'] }],
  directions: ['Slice the citrus.', 'Toss with fennel.'],
  sourceKind: 'url',
  tags: ['side'],
};

it('restores tag catalog when present and supports legacy manifests', () => {
  expect(backupCollections({ collections: {} })).toEqual(['Recipe', 'Menu', 'AllowedUser']);
  expect(backupCollections({ collections: { Tag: { count: 1 } } })).toEqual(['Recipe', 'Menu', 'AllowedUser', 'Tag']);
});

it('resumes a restore only when existing recipe documents exactly match source records', () => {
  expect(pendingRecords([recipeA, recipeB], [
    { ...recipeA, _etag: 'system-generated' },
  ])).toEqual([recipeB]);

  expect(() => pendingRecords([recipeA, recipeB], [{ ...recipeA, name: 'Changed recipe' }]))
    .toThrow('unexpected or changed');
  expect(() => pendingRecords([recipeA, recipeB], [{ ...recipeB, id: '507f1f77bcf86cd799439099' }]))
    .toThrow('unexpected or changed');
  expect(() => pendingRecords([recipeA, recipeB], [recipeA, { ...recipeA }]))
    .toThrow('unexpected or changed');
});

it('rejects invalid restore collection checksums and document shapes', () => {
  const content = JSON.stringify([recipeA, recipeB]);
  const expected = { count: 2, sha256: checksum(content) };

  expect(verifyBackup(content, expected)).toEqual([recipeA, recipeB]);
  expect(() => verifyBackup(content, { count: 1, sha256: checksum(content) })).toThrow('Invalid backup collection');
  expect(() => verifyBackup(content, { count: 2, sha256: 'incorrect' })).toThrow('Backup checksum mismatch');
  const invalidContent = JSON.stringify([{ id: 'invalid' }]);
  expect(() => verifyBackup(invalidContent, { count: 1, sha256: checksum(invalidContent) })).toThrow('Invalid backup collection');
});

it('confirms a recipe write by readback after an ambiguous create conflict', async () => {
  const create = jest.fn().mockRejectedValue({ code: 409 });
  const read = jest.fn().mockResolvedValue({ resource: { ...recipeA, _etag: 'system-generated' } });

  await expect(insertVerified({ items: { create }, item: () => ({ read }) }, recipeA)).resolves.toBeUndefined();

  read.mockResolvedValue({ resource: { ...recipeA, name: 'Changed after conflict' } });
  await expect(insertVerified({ items: { create }, item: () => ({ read }) }, recipeA)).rejects.toThrow('readback mismatch');
});
