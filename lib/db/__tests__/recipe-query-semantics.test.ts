import { getRecipesByIds, listRecipes } from '@/lib/services/recipe-service';
import { listDocuments } from '@/lib/db/nosql';
import type { Recipe } from '@/types/recipe';
import type { SqlQuerySpec } from '@azure/cosmos';

jest.mock('@/lib/db/nosql', () => ({
  ...jest.requireActual('@/lib/db/nosql'),
  listDocuments: jest.fn(),
}));

const recipes: Recipe[] = Array.from({ length: 105 }, (_, index) => ({
  id: index.toString(16).padStart(24, '0'),
  name: index === 0 ? 'APPLE Pie' : `Recipe ${index}`,
  ingredients: [], directions: [], tags: index === 0 ? ['sweet'] : [],
  notes: [], sourceKind: 'manual', createdAt: new Date(), updatedAt: new Date(),
}));

beforeEach(() => {
  jest.mocked(listDocuments).mockReset();
  jest.mocked(listDocuments).mockImplementation(async (_collection, spec) => {
    const query = spec as SqlQuerySpec | undefined;
    const parameters = query?.parameters ?? [];
    let result = recipes;
    if (query?.query.includes('c.id IN')) {
      const ids = new Set(parameters.map(p => p.value));
      result = result.filter(recipe => ids.has(recipe.id));
    }
    if (query?.query.includes('CONTAINS(c.name')) {
      const search = String(parameters.find(p => p.name === '@search')?.value);
      result = result.filter(recipe => recipe.name.includes(search));
    }
    if (query?.query.includes('ARRAY_CONTAINS(c.tags')) {
      const tags = parameters.filter(p => p.name.startsWith('@tag')).map(p => String(p.value));
      result = result.filter(recipe => tags.every(tag => recipe.tags.includes(tag)));
    }
    if (query?.query.includes('c.sourceKind =')) {
      const sourceKind = parameters.find(p => p.name === '@sourceKind')?.value;
      result = result.filter(recipe => recipe.sourceKind === sourceKind);
    }
    return result as never;
  });
});

it('matches literal Unicode names and every tag before calculating page totals', async () => {
  const first = { ...recipes[0], name: 'Éclair [sweet]', tags: ['dessert', 'quick'], legacyId: 7 };
  const second = { ...first, id: recipes[1].id, name: 'éclair [sweet] two' };
  const wrongTag = { ...first, id: recipes[2].id, tags: ['dessert'] };
  const wrongSource = { ...first, id: recipes[3].id, sourceKind: 'url' as const };
  jest.mocked(listDocuments).mockResolvedValueOnce([first, second, wrongTag, wrongSource]);
  const result = await listRecipes({
    search: 'éclair [sweet]', tags: ['dessert', 'quick'], sourceKind: 'manual',
    sort: 'name-asc', page: 2, limit: 1,
  });
  expect(result).toMatchObject({ total: 2, page: 2, limit: 1, totalPages: 2 });
  expect(result.recipes.map(recipe => recipe.id)).toEqual([second.id]);
  expect(result.recipes[0]).not.toHaveProperty('legacyId');
  expect(first.legacyId).toBe(7);
});

it.each([
  ['viewed-asc', ['new-unviewed', 'old-unviewed', 'old-viewed', 'new-viewed']],
  ['viewed-desc', ['new-viewed', 'old-viewed', 'new-unviewed', 'old-unviewed']],
] as const)('preserves %s ordering for viewed and unviewed recipes', async (sort, expected) => {
  const fixture = [
    { ...recipes[0], name: 'old-unviewed', createdAt: new Date('2020-01-01') },
    { ...recipes[1], name: 'new-viewed', lastViewed: new Date('2024-01-01') },
    { ...recipes[2], name: 'new-unviewed', createdAt: new Date('2021-01-01') },
    { ...recipes[3], name: 'old-viewed', lastViewed: new Date('2023-01-01') },
  ];
  jest.mocked(listDocuments).mockResolvedValueOnce(fixture);
  expect((await listRecipes({ sort, limit: 10 })).recipes.map(recipe => recipe.name)).toEqual(expected);
});

it('preserves case-insensitive search when the datastore evaluates predicates', async () => {
  const result = await listRecipes({ search: 'apple', tags: ['sweet'] });
  expect(result.recipes.map(recipe => recipe.name)).toEqual(['APPLE Pie']);
});

it('reads more than 100 IDs in bounded queries in requested order', async () => {
  const ids = recipes.map(recipe => recipe.id).reverse();
  const result = await getRecipesByIds([...ids, ids[0].toUpperCase()]);
  expect(result.map(recipe => recipe.id)).toEqual(ids);
  expect(listDocuments).toHaveBeenCalledTimes(2);
  for (const [, query] of jest.mocked(listDocuments).mock.calls) {
    expect(query?.parameters?.length).toBeLessThanOrEqual(100);
  }
});
