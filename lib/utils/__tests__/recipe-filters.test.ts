import { parseRecipeFilters, serializeRecipeFilters } from '../recipe-filters';

it('parses repeated and comma-separated tags with compatibility', () => {
  const params = new URLSearchParams('tags=dinner%2Cquick&tags=vegetarian&sort=created-desc&page=2&limit=50');
  expect(parseRecipeFilters(params)).toEqual({
    tags: ['dinner', 'quick', 'vegetarian'], sort: 'created-desc', page: 2, limit: 50,
  });
});

it('normalizes and serializes equivalent filter objects consistently', () => {
  const a = serializeRecipeFilters({ tags: [' quick ', 'dinner', 'quick'], search: ' soup ' }).toString();
  const b = serializeRecipeFilters({ search: 'soup', tags: ['dinner', 'quick'] }).toString();
  expect(a).toBe(b);
});

it('preserves invalid values so API schema validation can reject them', () => {
  const parsed = parseRecipeFilters(new URLSearchParams('sourceKind=bogus&sort=no-sort'));
  expect(parsed.sourceKind).toBe('bogus');
  expect(parsed.sort).toBe('no-sort');
});
