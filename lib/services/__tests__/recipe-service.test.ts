import { createDocument, mutateDocument, newId } from '@/lib/db/nosql';
import { createRecipe, RecipeNotFoundError, RecipeUpdateIndexError, updateRecipe } from '../recipe-service';
import type { Recipe } from '@/types/recipe';
import { ensureTags } from '@/lib/services/tag-service';

jest.mock('@/lib/db/nosql', () => ({
  mutateDocument: jest.fn(),
  createDocument: jest.fn(), deleteDocument: jest.fn(), getDocument: jest.fn(),
  listDocuments: jest.fn(), newId: jest.fn(), normalizeId: jest.fn(),
}));
jest.mock('@/lib/services/tag-service', () => ({ ensureTags: jest.fn(), getTagNames: jest.fn() }));

const recipe: Recipe = {
  id: 'a'.repeat(24), name: 'Soup',
  ingredients: [{ ingredients: ['water'] }], directions: ['Mix', 'Boil'],
  tags: ['dinner'], notes: ['Serve warm'], sourceKind: 'manual',
  createdAt: new Date('2024-01-01'), updatedAt: new Date('2024-01-01'),
};

beforeEach(() => jest.resetAllMocks());

it('registers tags before creating a recipe and aborts on catalog errors', async () => {
  jest.mocked(newId).mockReturnValue(recipe.id);
  jest.mocked(ensureTags).mockRejectedValueOnce(new Error('catalog unavailable'));
  await expect(createRecipe(recipe)).rejects.toThrow('catalog unavailable');
  expect(createDocument).not.toHaveBeenCalled();
  await createRecipe(recipe);
  expect(ensureTags).toHaveBeenLastCalledWith(['dinner']);
  expect(jest.mocked(ensureTags).mock.invocationCallOrder[1]).toBeLessThan(jest.mocked(createDocument).mock.invocationCallOrder[0]);
});

it('can leave registered tags when the subsequent recipe write fails', async () => {
  jest.mocked(newId).mockReturnValue(recipe.id);
  jest.mocked(createDocument).mockRejectedValueOnce(new Error('recipe write failed'));
  await expect(createRecipe(recipe)).rejects.toThrow('recipe write failed');
  expect(ensureTags).toHaveBeenCalledWith(['dinner']);
  expect(jest.mocked(ensureTags).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(createDocument).mock.invocationCallOrder[0]);
});

it('validates recipe writes before registering tags or mutating storage', async () => {
  await expect(createRecipe({ ...recipe, name: '' })).rejects.toMatchObject({ name: 'ZodError' });
  expect(ensureTags).not.toHaveBeenCalled();
  expect(createDocument).not.toHaveBeenCalled();
  await expect(updateRecipe({ id: recipe.id, tags: ['valid'] }, {
    tagUpdates: [{ index: -1, value: 'invalid' }],
  })).rejects.toMatchObject({ name: 'ZodError' });
  expect(mutateDocument).not.toHaveBeenCalled();
  expect(ensureTags).not.toHaveBeenCalled();
});

it('reapplies indexed changes to the latest document on an optimistic retry', async () => {
  jest.mocked(mutateDocument).mockImplementation(async (_collection, _id, mutate) => {
    await mutate(recipe);
    const latest: Recipe = { ...recipe, tags: ['concurrent'], directions: ['Stir', 'Boil'] };
    return mutate(latest);
  });
  const updated = await updateRecipe({ id: recipe.id, name: 'New soup' }, {
    directionUpdates: [{ index: 1, value: 'Simmer' }],
  });
  expect(updated.name).toBe('New soup');
  expect(updated.directions).toEqual(['Stir', 'Simmer']);
  expect(updated.tags).toEqual(['concurrent']);
  expect(ensureTags).toHaveBeenNthCalledWith(1, ['dinner']);
  expect(ensureTags).toHaveBeenNthCalledWith(2, ['concurrent']);
});

it('applies indexed changes after replacements for every array', async () => {
  jest.mocked(mutateDocument).mockImplementation(async (_collection, _id, mutate) => mutate(recipe));
  const updated = await updateRecipe({
    id: recipe.id, directions: ['A', 'B'], tags: ['old'],
  }, {
    ingredientUpdates: [{ index: 0, value: { ingredients: ['stock'] } }],
    directionUpdates: [{ index: 1, value: 'C' }],
    tagUpdates: [{ index: 0, value: 'new' }],
    noteUpdates: [{ index: 0, value: 'Serve cold' }],
  });
  expect(updated.ingredients).toEqual([{ ingredients: ['stock'] }]);
  expect(updated.directions).toEqual(['A', 'C']);
  expect(updated.tags).toEqual(['new']);
  expect(updated.notes).toEqual(['Serve cold']);
});

it('rejects invalid indices and reports missing recipes', async () => {
  jest.mocked(mutateDocument).mockImplementation(async (_collection, _id, mutate) => mutate(recipe));
  await expect(updateRecipe({ id: recipe.id }, {
    directionUpdates: [{ index: 2, value: 'Invalid' }],
  })).rejects.toBeInstanceOf(RecipeUpdateIndexError);
  jest.mocked(mutateDocument).mockResolvedValue(null);
  await expect(updateRecipe({ id: recipe.id })).rejects.toBeInstanceOf(RecipeNotFoundError);
});

it('preserves explicit empty fields but leaves omitted fields unchanged', async () => {
  const original: Recipe = { ...recipe, source: 'https://example.com', prepTime: '15 min', servings: '4' };
  jest.mocked(mutateDocument).mockImplementation(async (_collection, _id, mutate) => mutate(original));
  const updated = await updateRecipe({ id: recipe.id, source: '', prepTime: '' });
  expect(updated.source).toBe('');
  expect(updated.prepTime).toBe('');
  expect(updated.servings).toBe('4');
});

it('converts JSON update timestamps to Dates for the service and storage', async () => {
  jest.mocked(mutateDocument).mockImplementation(async (_collection, _id, mutate) => mutate(recipe));
  const updated = await updateRecipe({ id: recipe.id, lastViewed: '2024-06-01T12:00:00.000Z' });
  expect(updated.lastViewed).toEqual(new Date('2024-06-01T12:00:00.000Z'));
  await expect(updateRecipe({ id: recipe.id, lastViewed: 'not-a-date' })).rejects.toMatchObject({ name: 'ZodError' });
});
