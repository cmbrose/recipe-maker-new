import { parseRecipeFilters, parseRecipePageFilters, serializeRecipeFilters } from '../recipe-filters';
import { getTagFilterUrl, parseTagsFromUrl } from '../tag-url';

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

it('round trips literal commas without changing legacy comma-separated URLs', () => {
  const filters = { tags: ['salt, pepper', 'dinner'] };
  const encoded = serializeRecipeFilters(filters);
  expect(parseRecipeFilters(encoded).tags).toEqual(['dinner', 'salt, pepper']);
  const url = new URL(getTagFilterUrl('salt, pepper'), 'https://example.test');
  expect(parseTagsFromUrl(url.searchParams)).toEqual(['salt, pepper']);
  expect(parseRecipeFilters(new URLSearchParams('tags=dinner,quick')).tags).toEqual(['dinner', 'quick']);
});

it('validates page sort and source while retaining compatible pagination behavior', () => {
  expect(parseRecipePageFilters(new URLSearchParams('sort=invalid&sourceKind=bad&tags=fast,cheap'))).toEqual({
    tags: ['cheap', 'fast'], sort: 'viewed-desc',
  });
  expect(parseRecipeFilters(new URLSearchParams('page=bad&limit=101'))).toEqual({ limit: 100 });
});

it.each(['0', '-1', '1.5', '12abc', '', ' 1'])('ignores malformed or zero pagination value %j', value => {
  const params = new URLSearchParams({ page: value, limit: value });
  expect(parseRecipeFilters(params)).toEqual({});
});

it('clamps a positive limit while preserving the requested page', () => {
  expect(parseRecipeFilters(new URLSearchParams('page=999&limit=1000'))).toEqual({ page: 999, limit: 100 });
});
