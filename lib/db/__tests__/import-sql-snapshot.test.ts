import { createHash } from 'node:crypto';
import { countMissingRecipeReferences, excludeLegacyDuplicateMenus, prepareCollection } from '../../../scripts/import-sql-snapshot';
import { verifyRows } from '../../../scripts/verify-sql-snapshot';

function manifest(content: string, count: number) {
  return { count, sha256: createHash('sha256').update(content).digest('hex') };
}

describe('SQL snapshot import validation', () => {
  const document = { _id: { $oid: '000000000000000000000001' }, createdAt: { $date: { $numberLong: '0' } } };
  const content = `${JSON.stringify([document])}\n`;

  it('preserves canonical EJSON and document IDs', () => {
    const result = prepareCollection(content, manifest(content, 1));
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(document._id.$oid);
    expect(result[0].document).toBe(JSON.stringify(document));
  });

  it('rejects altered content and counts', () => {
    expect(() => prepareCollection(content, { ...manifest(content, 1), sha256: 'bad' })).toThrow('checksum');
    expect(() => prepareCollection(content, manifest(content, 2))).toThrow('count');
  });

  it('preserves string IDs separately from ObjectIds', () => {
    const stringId = { _id: document._id.$oid };
    const mixed = `${JSON.stringify([document, stringId])}\n`;
    const result = prepareCollection(mixed, manifest(mixed, 2));
    expect(result[0].keyHex).not.toBe(result[1].keyHex);
    expect(result[1].id).toBe(stringId._id);
  });

  it('rejects duplicate and invalid IDs', () => {
    const duplicate = `${JSON.stringify([document, document])}\n`;
    expect(() => prepareCollection(duplicate, manifest(duplicate, 2))).toThrow('duplicate');
    const invalid = `${JSON.stringify([{ _id: { $oid: 'not-an-object-id' } }])}\n`;
    expect(() => prepareCollection(invalid, manifest(invalid, 1))).toThrow();
  });

  it('compares every SQL document and its binary ID against the backup', () => {
    const records = prepareCollection(content, manifest(content, 1));
    const row = { id_key: records[0].key, document: records[0].document };
    expect(() => verifyRows([row], records)).not.toThrow();
    expect(() => verifyRows([], records)).toThrow('differs');
    expect(() => verifyRows([{ ...row, document: '{}' }], records)).toThrow('differs');
    expect(() => verifyRows([{ ...row, id_key: Buffer.from('other') }], records)).toThrow('differs');

    const second = { _id: { $oid: '000000000000000000000002' } };
    const twoDocuments = `${JSON.stringify([document, second])}\n`;
    const twoRecords = prepareCollection(twoDocuments, manifest(twoDocuments, 2));
    expect(() => verifyRows([row, row], twoRecords)).toThrow('differs');
  });

  it('classifies direct, legacy, ambiguous, and missing references without changing them', () => {
    const recipes = [
      { id: 'existing', document: '{"legacyId":"legacy"}' },
      { id: 'second', document: '{"legacyId":"duplicate"}' },
      { id: 'third', document: '{"legacyId":"duplicate"}' },
    ];
    const menus = [{ data: { recipeIds: ['existing', 'legacy', 'duplicate', 'missing'] } }];
    expect(countMissingRecipeReferences(recipes, menus)).toEqual({ direct: 1, legacy: 1, ambiguous: 1, unresolved: 1 });
    expect(menus[0].data.recipeIds).toEqual(['existing', 'legacy', 'duplicate', 'missing']);
  });

  it('excludes only two verified legacy duplicates with 44 directly resolving references', () => {
    const recipes = Array.from({ length: 44 }, (_, i) => ({
      id: `recipe-${i}`,
      document: JSON.stringify({ legacyId: `legacy-${i}` }),
    }));
    const menus = ['first', 'second'].flatMap((name, group) => {
      const start = group * 22;
      const selected = recipes.slice(start, start + 22);
      return [
        { data: { _id: `old-${group}`, name, recipeIds: selected.map((_, i) => `legacy-${start + i}`) } },
        { data: { _id: { $oid: `new-${group}` }, name, recipeIds: selected.map(recipe => recipe.id) } },
      ];
    });
    const result = excludeLegacyDuplicateMenus(recipes, menus);
    expect(result.excluded).toHaveLength(2);
    expect(result.retained).toHaveLength(2);
    expect(result.references).toEqual({ direct: 44, legacy: 0, ambiguous: 0, unresolved: 0 });

    menus[0].data.recipeIds[0] = 'not-a-legacy-id';
    expect(() => excludeLegacyDuplicateMenus(recipes, menus)).toThrow('not an unambiguous duplicate');
  });

  it('rejects two legacy menus matched to the same retained menu', () => {
    const recipes = Array.from({ length: 44 }, (_, i) => ({
      id: `recipe-${i}`,
      document: JSON.stringify({ legacyId: `legacy-${i}` }),
    }));
    const legacy = recipes.slice(0, 22).map((_, i) => `legacy-${i}`);
    const modern = recipes.slice(0, 22).map(recipe => recipe.id);
    const menus = [
      { data: { _id: 'old-1', name: 'first', recipeIds: legacy } },
      { data: { _id: 'old-2', name: 'first', recipeIds: legacy } },
      { data: { _id: { $oid: 'new-1' }, name: 'first', recipeIds: modern } },
      { data: { _id: { $oid: 'new-2' }, name: 'second', recipeIds: recipes.slice(22).map(recipe => recipe.id) } },
    ];
    expect(() => excludeLegacyDuplicateMenus(recipes, menus)).toThrow('not an unambiguous duplicate');
  });
});
