import { convertValue, prepareRecords, pendingRecords, insertVerified } from '../../../scripts/import-nosql-backup';

const oid = (id: string) => ({ $oid: id.repeat(24) });
const date = { $date: { $numberLong: '0' } };

it('converts canonical dates and integers while rejecting unsupported BSON', () => {
  expect(convertValue({ createdAt: date, legacyId: { $numberInt: '42' } }))
    .toEqual({ createdAt: '1970-01-01T00:00:00.000Z', legacyId: 42 });
  expect(() => convertValue({ $numberLong: '9007199254740993' })).toThrow('Unsupported BSON');
  expect(() => convertValue({ $numberInt: '999999999999' })).toThrow('Invalid BSON');
});

it('resumes only when all existing target documents exactly match the source', () => {
  const expected = [{ id: 'a', value: 1 }, { id: 'b', value: 2 }];
  expect(pendingRecords(expected, [{ id: 'a', value: 1, _etag: 'system' }])).toEqual([expected[1]]);
  expect(() => pendingRecords(expected, [{ id: 'a', value: 3 }])).toThrow('unexpected or changed');
  expect(() => pendingRecords(expected, [{ id: 'c', value: 1 }])).toThrow('unexpected or changed');
  expect(() => pendingRecords(expected, [{ id: 'a', value: 1 }, { id: 'a', value: 1 }])).toThrow('unexpected or changed');
});

it('verifies a matching document after an ambiguous create conflict', async () => {
  const doc = { id: 'a', value: 1 };
  const create = jest.fn().mockRejectedValue({ code: 409 });
  const read = jest.fn().mockResolvedValue({ resource: { ...doc, _etag: 'system' } });
  await expect(insertVerified({ items: { create }, item: () => ({ read }) }, doc)).resolves.toBeUndefined();
  read.mockResolvedValue({ resource: { id: 'a', value: 2 } });
  await expect(insertVerified({ items: { create }, item: () => ({ read }) }, doc)).rejects.toThrow('readback mismatch');
});

it('preserves documents and only excludes verified duplicate legacy menus', () => {
  const collections = {
    Recipe: [{ _id: oid('1'), legacyId: { $numberInt: '10' }, createdAt: date }],
    Menu: [
      { _id: oid('2'), name: 'one', recipeIds: ['1'.repeat(24)] },
      { _id: oid('3'), name: 'two', recipeIds: [] },
      { _id: oid('5'), name: 'new', recipeIds: [] },
      { _id: 'old-one', name: 'one', recipeIds: ['10'] },
      { _id: 'old-two', name: 'two', recipeIds: [] },
    ],
    AllowedUser: [{ _id: oid('4'), createdAt: date }],
  };
  expect(prepareRecords(collections)).toMatchObject({
    Recipe: [{ id: '1'.repeat(24), legacyId: 10, createdAt: '1970-01-01T00:00:00.000Z' }],
    Menu: [{ id: '2'.repeat(24) }, { id: '3'.repeat(24) }, { id: '5'.repeat(24) }],
  });
  collections.Menu[3].recipeIds = ['11'];
  expect(() => prepareRecords(collections)).toThrow('not an unambiguous duplicate');
});
