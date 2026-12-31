import { ObjectId } from 'mongodb';
import { listSqlDocuments, mutateSqlDocument } from '../sql-store';
import { getAllTags, listRecipes, updateRecipe } from '../../services/sql-recipe-service';

jest.mock('../sql-store', () => ({
  listSqlDocuments: jest.fn(), getSqlDocument: jest.fn(), insertSqlDocument: jest.fn(),
  deleteSqlDocument: jest.fn(), mutateSqlDocument: jest.fn(),
}));

const docs = [
  { _id: new ObjectId('000000000000000000000001'), name: 'Cake [easy]', sourceKind: 'manual',
    tags: ['dessert', 'easy'], ingredients: [], directions: [], notes: [],
    createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-01'), lastViewed: null },
  { _id: new ObjectId('000000000000000000000002'), name: 'Apple pie', sourceKind: 'url',
    tags: ['dessert'], ingredients: [], directions: [], notes: [],
    createdAt: new Date('2026-01-02'), updatedAt: new Date('2026-01-02'), lastViewed: new Date('2026-02-01') },
];

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(listSqlDocuments).mockResolvedValue(docs);
});

it('filters literal search, all tags and source kind before sorting and paging', async () => {
  expect((await listRecipes({ search: '[easy]' })).recipes.map(r => r.name)).toEqual(['Cake [easy]']);
  expect((await listRecipes({ tags: ['dessert', 'easy'] })).total).toBe(1);
  expect((await listRecipes({ sourceKind: 'url' })).total).toBe(1);
  const result = await listRecipes({ sort: 'name-asc', page: 2, limit: 1 });
  expect(result.recipes.map(r => r.name)).toEqual(['Cake [easy]']);
  expect(result).toMatchObject({ total: 2, totalPages: 2, page: 2, limit: 1 });
  expect(await getAllTags()).toEqual(['dessert', 'easy']);
});

it('retains the existing ordering for viewed and unviewed recipes', async () => {
  expect((await listRecipes({ sort: 'viewed-desc' })).recipes.map(r => r.name)).toEqual(['Apple pie', 'Cake [easy]']);
  expect((await listRecipes({ sort: 'viewed-asc' })).recipes.map(r => r.name)).toEqual(['Cake [easy]', 'Apple pie']);
});

it('merges updates under the store mutation instead of replacing existing fields', async () => {
  jest.mocked(mutateSqlDocument).mockImplementation(async (_collection, _id, mutate) => mutate(docs[0]));
  const result = await updateRecipe({ id: docs[0]._id.toHexString(), name: 'Updated' });
  expect(result.name).toBe('Updated');
  expect(result.tags).toEqual(['dessert', 'easy']);
});
