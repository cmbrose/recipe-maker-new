import { CreateRecipeSchema, UpdateRecipeSchema, UrlSchema } from '../validation';

const recipe = {
  name: 'Soup', ingredients: [{ ingredients: ['water'] }], directions: ['Boil'], sourceKind: 'manual',
};

it.each(['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://example.com/image'])(
  'rejects unsafe URL scheme %s in recipe write schemas',
  (url) => {
    expect(UrlSchema.safeParse(url).success).toBe(false);
    for (const field of ['source', 'previewUrl']) {
      expect(CreateRecipeSchema.safeParse({ ...recipe, [field]: url }).success).toBe(false);
      expect(UpdateRecipeSchema.safeParse({ id: '1', [field]: url }).success).toBe(false);
    }
  }
);

it.each(['http://example.com/a', 'https://example.com/a'])('accepts web URL %s', (url) => {
  expect(UrlSchema.safeParse(url).success).toBe(true);
  expect(CreateRecipeSchema.safeParse({ ...recipe, source: url, previewUrl: url }).success).toBe(true);
});
