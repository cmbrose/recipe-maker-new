import { compareRows } from '../../../scripts/compare-cutover-backup';

it('compares document contents semantically regardless of object key order', () => {
  const source = [{ id: 'a', document: '{"nested":{"a":1,"b":2},"list":[1,2]}' }];
  const target = [{ id: 'a', document: '{"list":[1,2],"nested":{"b":2,"a":1}}' }];
  expect(compareRows(source, target)).toEqual({ changed: 0, missing: 0, extra: 0 });
});

it('reports changed, missing and extra records without listing IDs', () => {
  const source = [{ id: 'a', document: '{"n":1}' }, { id: 'b', document: '{}' }];
  const target = [{ id: 'a', document: '{"n":2}' }, { id: 'c', document: '{}' }];
  expect(compareRows(source, target)).toEqual({ changed: 1, missing: 1, extra: 1 });
});

it('rejects duplicate source IDs', () => {
  const row = { id: 'a', document: '{}' };
  expect(() => compareRows([row, row], [])).toThrow('Duplicate source ID');
});
