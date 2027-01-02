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
    return result as never;
  });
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
