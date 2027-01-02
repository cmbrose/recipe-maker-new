import { NextRequest } from 'next/server';
import { GET as list } from '../route';
import { GET as search } from '../search/route';
import { listDocuments } from '@/lib/db/nosql';
import type { Recipe } from '@/types/recipe';

jest.mock('@/lib/db/nosql', () => ({
  listDocuments: jest.fn(), getDocument: jest.fn(), createDocument: jest.fn(),
  deleteDocument: jest.fn(), mutateDocument: jest.fn(), newId: jest.fn(), normalizeId: jest.fn(),
}));
jest.mock('@/lib/services/tag-service', () => ({ ensureTags: jest.fn(), getTagNames: jest.fn() }));
jest.mock('@/lib/utils/auth', () => ({ requireAuth: jest.fn() }));

const recipes: Recipe[] = ['Apple [pie]', 'Apple cake', 'Banana'].map((name, index) => ({
  id: String(index + 1).repeat(24), name, tags: ['dessert'], sourceKind: 'manual',
  ingredients: [], directions: [], notes: [], createdAt: new Date(`2024-01-0${index + 1}`),
  updatedAt: new Date('2024-01-01'),
}));

beforeEach(() => {
  jest.mocked(listDocuments).mockReset();
  jest.mocked(listDocuments).mockResolvedValue(recipes);
});

it('returns filtered, paginated results and totals in the API envelope', async () => {
  const response = await list(new NextRequest('http://localhost/api/recipes?search=apple&sort=name-asc&page=2&limit=1'));
  expect(response.status).toBe(200);
  const { data } = await response.json();
  expect(data).toMatchObject({ total: 2, totalPages: 2, page: 2, limit: 1 });
  expect(data.recipes.map((recipe: Recipe) => recipe.name)).toEqual(['Apple cake']);
});

it.each(['0', '-1', 'bad', '1.5'])('retains the default page and limit for %s', async value => {
  const response = await list(new NextRequest(`http://localhost/api/recipes?page=${value}&limit=${value}`));
  expect(response.status).toBe(200);
  expect((await response.json()).data).toMatchObject({ page: 1, limit: 20, total: 3, totalPages: 1 });
});

it('clamps a large limit and retains the page even when it is beyond the result set', async () => {
  const response = await list(new NextRequest('http://localhost/api/recipes?page=9&limit=101'));
  expect((await response.json()).data).toMatchObject({ page: 9, limit: 100, total: 3, totalPages: 1, recipes: [] });
});

it('treats advanced search text literally and combines it with tags', async () => {
  const response = await search(new NextRequest('http://localhost/api/recipes/search?q=tag%3Adessert%20%5Bpie%5D'));
  expect(response.status).toBe(200);
  const { data } = await response.json();
  expect(data.total).toBe(1);
  expect(data.recipes.map((recipe: Recipe) => recipe.name)).toEqual(['Apple [pie]']);
});
