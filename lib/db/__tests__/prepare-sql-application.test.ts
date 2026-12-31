import { BSON, ObjectId, Int32 } from 'mongodb';
import { prepareApplicationRecords, validateReferences, verifyApplicationRows } from '../../../scripts/prepare-sql-application';

const recipeId = new ObjectId('000000000000000000000001');
const menuId = new ObjectId('000000000000000000000002');
const userId = new ObjectId('000000000000000000000003');
const date = new Date('2026-01-02T03:04:05.123Z');

function row(doc: { _id: ObjectId; [key: string]: unknown }) {
  const document = BSON.EJSON.stringify(doc, { relaxed: false });
  return { id_key: Buffer.from(JSON.stringify({ $oid: doc._id.toHexString() })), document };
}

function fixtures() {
  return {
    Recipe: [row({ _id: recipeId, name: 'Recipe', sourceKind: 'manual', createdAt: date,
      updatedAt: date, tags: [], notes: [], directions: [], ingredients: [], legacyId: new Int32(42) })],
    Menu: [row({ _id: menuId, name: 'Menu', recipeIds: [recipeId.toHexString()], createdAt: date, updatedAt: date })],
    AllowedUser: [row({ _id: userId, email: 'person@example.test', createdAt: date })],
  };
}

describe('SQL application staging preparation', () => {
  it('preserves canonical documents and validates references', () => {
    const source = fixtures();
    const records = {
      Recipe: prepareApplicationRecords(source.Recipe, 'Recipe'),
      Menu: prepareApplicationRecords(source.Menu, 'Menu'),
      AllowedUser: prepareApplicationRecords(source.AllowedUser, 'AllowedUser'),
    };
    expect(records.Recipe[0].document).toBe(source.Recipe[0].document);
    expect(records.Recipe[0].doc.legacyId._bsontype).toBe('Int32');
    expect(records.Recipe[0].doc.createdAt).toEqual(date);
    expect(() => validateReferences(records)).not.toThrow();
    expect(() => verifyApplicationRows([{ id: recipeId.toHexString(), document: source.Recipe[0].document }], records.Recipe)).not.toThrow();
    expect(() => verifyApplicationRows([{ id: recipeId.toHexString(), document: '{}' }], records.Recipe)).toThrow('verification');
  });

  it('rejects duplicate IDs, wrong binary keys, and invalid documents', () => {
    const source = fixtures();
    expect(() => prepareApplicationRecords([source.Recipe[0], source.Recipe[0]], 'Recipe')).toThrow('duplicate');
    expect(() => prepareApplicationRecords([{ ...source.Recipe[0], id_key: Buffer.from('bad') }], 'Recipe')).toThrow('ID key');
    expect(() => prepareApplicationRecords([row({ _id: recipeId, createdAt: date })], 'Recipe')).toThrow('document');
    expect(() => prepareApplicationRecords([row({ _id: userId, email: 'person@example.test', createdAt: 'bad' })], 'AllowedUser')).toThrow('creation date');
  });

  it('rejects missing recipe references and duplicate verification rows', () => {
    const source = fixtures();
    const records = {
      Recipe: prepareApplicationRecords(source.Recipe, 'Recipe'),
      Menu: prepareApplicationRecords(source.Menu, 'Menu'),
      AllowedUser: prepareApplicationRecords(source.AllowedUser, 'AllowedUser'),
    };
    records.Menu[0].doc.recipeIds.push('missing');
    expect(() => validateReferences(records)).toThrow('missing recipe');
    const actual = { id: recipeId.toHexString(), document: source.Recipe[0].document };
    expect(() => verifyApplicationRows([actual, actual], records.Recipe)).toThrow('verification');
  });
});
