import { canonicalize, checksum, snapshot } from '../../../scripts/backup-nosql';

it('sorts keys while preserving array order', () => {
  expect(canonicalize({ z: 1, a: [{ z: 2, a: 3 }] })).toEqual({ a: [{ a: 3, z: 2 }], z: 1 });
  expect(checksum('x')).toHaveLength(64);
});

it('sorts documents and strips Cosmos metadata', async () => {
  const db = { container: () => ({ items: { query: () => ({ fetchAll: async () => ({
    resources: [{ id: 'b', _etag: 'secret', n: 1 }, { id: 'a', _ts: 1, n: 2 }],
  }) }) } }) };
  expect(await snapshot(db, 'Recipe')).toEqual({ content: '[{"id":"a","n":2},{"id":"b","n":1}]\n', count: 2 });
});
