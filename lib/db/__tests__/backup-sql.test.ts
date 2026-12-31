import { BSON, Int32, ObjectId } from 'mongodb';
import { checksum } from '../../../scripts/backup-cosmos';
import { serializeRows } from '../../../scripts/backup-sql';
import { countMissingReferences, prepareBackupCollection, validateRestoreTarget } from '../../../scripts/restore-sql-backup';

describe('SQL logical backup serialization', () => {
  const first = new ObjectId('000000000000000000000001');
  const second = new ObjectId('000000000000000000000002');
  const document = BSON.EJSON.stringify({
    _id: first, createdAt: new Date('2026-01-02T03:04:05.123Z'), legacyId: new Int32(42),
  }, { relaxed: false });

  it('orders IDs and preserves each original EJSON document byte for byte', () => {
    const other = BSON.EJSON.stringify({ _id: second, name: 'other' }, { relaxed: false });
    const content = serializeRows([
      { id: second.toHexString(), document: other },
      { id: first.toHexString(), document },
    ]);
    expect(JSON.parse(content)).toEqual([
      { id: first.toHexString(), document }, { id: second.toHexString(), document: other },
    ]);
    const restored = BSON.EJSON.parse(JSON.parse(content)[0].document, { relaxed: false });
    expect(restored.createdAt).toEqual(new Date('2026-01-02T03:04:05.123Z'));
    expect(restored.legacyId._bsontype).toBe('Int32');
  });

  it('rejects duplicate IDs, invalid IDs and mismatched EJSON documents', () => {
    const row = { id: first.toHexString(), document };
    expect(() => serializeRows([row, row])).toThrow('duplicate');
    expect(() => serializeRows([{ ...row, id: 'invalid' }])).toThrow('ID');
    expect(() => serializeRows([{ ...row, id: second.toHexString() }])).toThrow('mismatch');
    expect(() => serializeRows([{ ...row, document: '{}' }])).toThrow('mismatch');
  });

  it('validates restore checksums and preserves missing menu references for review', () => {
    const row = { id: first.toHexString(), document };
    const content = serializeRows([row]);
    expect(prepareBackupCollection(content, { count: 1, sha256: checksum(content) })).toEqual([row]);
    expect(() => prepareBackupCollection(content, { count: 2, sha256: checksum(content) })).toThrow('count');
    expect(() => prepareBackupCollection(content, { count: 1, sha256: 'invalid' })).toThrow('checksum');
    const menuDocument = BSON.EJSON.stringify({
      _id: second, recipeIds: [first.toHexString(), 'missing'],
    }, { relaxed: false });
    expect(countMissingReferences({ Recipe: [row], Menu: [{ id: second.toHexString(), document: menuDocument }] })).toBe(1);
    const badMenu = BSON.EJSON.stringify({ _id: second, recipeIds: [42] }, { relaxed: false });
    expect(() => countMissingReferences({ Recipe: [row], Menu: [{ id: second.toHexString(), document: badMenu }] })).toThrow('invalid menu');
  });

  it('only accepts explicitly named isolated SQL restore targets', () => {
    expect(() => validateRestoreTarget('example.database.windows.net', 'recipe-maker-restore-abcdef')).not.toThrow();
    expect(() => validateRestoreTarget('example.database.windows.net', 'recipe-maker')).toThrow('isolated');
    expect(() => validateRestoreTarget('untrusted.example', 'recipe-maker-restore-abcdef')).toThrow('isolated');
    expect(() => validateRestoreTarget('example.database.windows.net', 'recipe-maker-restore-ABCDEF')).toThrow('isolated');
  });
});
