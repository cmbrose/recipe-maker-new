import { createDocument, deleteDocument, getDocument, listDocuments, mutateDocument, normalizeId } from '@/lib/db/nosql';
import type { Recipe } from '@/types/recipe';
import type { TagCatalogMarker, TagDocument } from '@/types/tag';

const mockRead = jest.fn();
const mockReplace = jest.fn();
const mockDelete = jest.fn();
const mockItem = jest.fn(() => ({ read: mockRead, replace: mockReplace, delete: mockDelete }));

jest.mock('@azure/cosmos', () => ({
  CosmosClient: jest.fn().mockImplementation(() => ({
    database: () => ({ container: () => ({ item: mockItem }) }),
  })),
}));
jest.mock('@azure/identity', () => ({
  AzureCliCredential: jest.fn(),
  ManagedIdentityCredential: jest.fn(),
}));

const id = 'a'.repeat(24);
const stored = { id, createdAt: '2020-01-01T00:00:00.000Z', legacyId: 7 };

if (false) {
  // @ts-expect-error a recipe cannot be read from the menu collection
  void listDocuments<Recipe>('Menu');
  // @ts-expect-error a recipe cannot be written to the menu collection
  void createDocument<Recipe>('Menu', {} as Recipe);
  // @ts-expect-error inferred recipe documents cannot be written to the menu collection
  void createDocument('Menu', {} as Recipe);
  void getDocument<TagDocument>('Tag', id);
  void getDocument<TagCatalogMarker>('Tag', id);
  // @ts-expect-error tag documents cannot be read from recipes
  void getDocument<TagDocument>('Recipe', id);
  // @ts-expect-error catalog markers cannot be written to menus
  void createDocument<TagCatalogMarker>('Menu', {} as TagCatalogMarker);
}

beforeAll(() => {
  process.env.COSMOS_NOSQL_ENDPOINT = 'https://example.documents.azure.com';
  process.env.COSMOS_NOSQL_DATABASE = 'test';
  process.env.COSMOS_IDENTITY_MODE = 'managed';
});
beforeEach(() => jest.clearAllMocks());
afterAll(() => {
  delete process.env.COSMOS_NOSQL_ENDPOINT;
  delete process.env.COSMOS_NOSQL_DATABASE;
  delete process.env.COSMOS_IDENTITY_MODE;
});

it('normalizes valid ObjectIds for point reads and deletes', async () => {
  mockRead.mockResolvedValue({ resource: stored });
  mockDelete.mockResolvedValue({});
  expect(normalizeId(id.toUpperCase())).toBe(id);
  expect((await getDocument<Recipe>('Recipe', id.toUpperCase()))?.createdAt).toEqual(new Date(stored.createdAt));
  await deleteDocument('Recipe', id.toUpperCase());
  expect(mockItem).toHaveBeenCalledWith(id, id);
  expect(() => normalizeId('invalid')).toThrow('Invalid document ID');
});

it('retries conditional updates and preserves unknown stored fields', async () => {
  mockRead.mockResolvedValue({ resource: stored, headers: { etag: 'etag' } });
  mockReplace.mockRejectedValueOnce({ code: 412 }).mockResolvedValueOnce({});
  await mutateDocument<Recipe>('Recipe', id.toUpperCase(), doc => ({ ...doc, updatedAt: new Date('2021-01-01') }));
  expect(mockRead).toHaveBeenCalledTimes(2);
  expect(mockReplace).toHaveBeenLastCalledWith(
    { ...stored, updatedAt: '2021-01-01T00:00:00.000Z' },
    { accessCondition: { type: 'IfMatch', condition: 'etag' } },
  );
});

it('propagates failures from asynchronous mutators rather than treating them as missing documents', async () => {
  mockRead.mockResolvedValue({ resource: stored, headers: { etag: 'etag' } });
  await expect(mutateDocument<Recipe>('Recipe', id, async () => { throw { code: 404 }; })).rejects.toEqual({ code: 404 });
  expect(mockReplace).not.toHaveBeenCalled();
});
