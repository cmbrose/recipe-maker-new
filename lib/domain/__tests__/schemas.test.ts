import { CreateRecipeSchema, UpdateRecipeSchema, CreateMenuSchema, UpdateMenuSchema } from '@/lib/utils/validation';

const recipe = {
  name: 'Soup',
  ingredients: [{ ingredients: ['water'] }],
  directions: ['Boil'],
  sourceKind: 'manual',
};

it('applies the same required recipe field constraints on create and update', () => {
  expect(CreateRecipeSchema.safeParse(recipe).success).toBe(true);
  expect(UpdateRecipeSchema.safeParse({ id: 'a'.repeat(24), name: 'Soup' }).success).toBe(true);
  expect(CreateRecipeSchema.safeParse({ ...recipe, name: '  ' }).success).toBe(false);
  expect(CreateRecipeSchema.safeParse({ ...recipe, ingredients: [{ ingredients: ['  '] }] }).success).toBe(false);
  expect(CreateRecipeSchema.safeParse({ ...recipe, directions: [''] }).success).toBe(false);
  expect(UpdateRecipeSchema.safeParse({ id: 'a'.repeat(24), directions: [] }).success).toBe(false);
  expect(UpdateRecipeSchema.safeParse({ id: 'invalid', name: 'Soup' }).success).toBe(false);
});

it('preserves empty-string clearing for recipe URL fields', () => {
  expect(CreateRecipeSchema.safeParse({ ...recipe, source: '', previewUrl: '' }).success).toBe(true);
  expect(UpdateRecipeSchema.safeParse({ id: 'a'.repeat(24), source: '' }).success).toBe(true);
});

it('validates menu recipe IDs and case-insensitive uniqueness on create and update', () => {
  const recipeId = 'a'.repeat(24);
  expect(CreateMenuSchema.safeParse({ name: 'Dinner', recipeIds: [recipeId] }).success).toBe(true);
  expect(CreateMenuSchema.safeParse({ name: 'Dinner', recipeIds: [recipeId, recipeId.toUpperCase()] }).success).toBe(false);
  expect(CreateMenuSchema.safeParse({ name: 'Dinner', recipeIds: ['invalid'] }).success).toBe(false);
  expect(UpdateMenuSchema.safeParse({ id: 'b'.repeat(24), recipeIds: [] }).success).toBe(true);
});
