import { pendingRecords, insertVerified } from '../../../scripts/restore-nosql-backup';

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
