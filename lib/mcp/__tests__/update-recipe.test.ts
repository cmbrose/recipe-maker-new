import { updateRecipeTool } from '../tools/update-recipe';
import { RecipeNotFoundError, RecipeUpdateIndexError, updateRecipe } from '@/lib/services/recipe-service';
import type { Recipe } from '@/types/recipe';

jest.mock('@/lib/services/recipe-service', () => ({
  ...jest.requireActual('@/lib/services/recipe-service'),
  updateRecipe: jest.fn(),
}));

const recipe: Recipe<Date> = {
  id: 'a'.repeat(24), name: 'Soup', ingredients: [{ ingredients: ['water'] }],
  directions: ['Boil'], sourceKind: 'manual', tags: ['dinner'], notes: [],
  createdAt: new Date('2024-01-01'), updatedAt: new Date('2024-01-01'),
};

beforeEach(() => {
  process.env.MCP_AUTH_ISSUER = 'https://issuer.example.com/';
  process.env.MCP_RESOURCE_URL = 'https://staging.example.com/api/mcp';
  jest.resetAllMocks();
  jest.mocked(updateRecipe).mockResolvedValue(recipe);
});

afterAll(() => {
  delete process.env.MCP_AUTH_ISSUER;
  delete process.env.MCP_RESOURCE_URL;
});

it.each(['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://example.com/image'])(
  'rejects unsafe URL scheme %s',
  (url) => {
    for (const field of ['source', 'previewUrl']) {
      expect(updateRecipeTool.inputSchema.safeParse({ id: recipe.id, [field]: url }).success).toBe(false);
    }
  }
);

it('passes only supplied changes and indexed operations to the service', async () => {
  const result = await updateRecipeTool.handler({
    id: recipe.id, name: 'New soup', directions: ['Mix', 'Bake'],
    directionUpdates: [{ index: 1, value: 'Boil' }],
    tagUpdates: [{ index: 0, value: 'lunch' }],
  });
  expect(updateRecipe).toHaveBeenCalledWith(
    { id: recipe.id, name: 'New soup', directions: ['Mix', 'Bake'] },
    expect.objectContaining({
      directionUpdates: [{ index: 1, value: 'Boil' }],
      tagUpdates: [{ index: 0, value: 'lunch' }],
    }),
  );
  expect(result.isError).toBeUndefined();
  expect(JSON.parse(result.content[0].text).recipe.browserUrl).toBe(`https://staging.example.com/recipes/${recipe.id}`);
});

it.each([new RecipeNotFoundError(), new RecipeUpdateIndexError(3, 1)])(
  'returns a tool error for an expected update failure',
  async (error) => {
    jest.mocked(updateRecipe).mockRejectedValue(error);
    const result = await updateRecipeTool.handler({ id: recipe.id });
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0].text).error).toBe(error.message);
  },
);

it('propagates unexpected service failures', async () => {
  jest.mocked(updateRecipe).mockRejectedValue(new Error('database unavailable'));
  await expect(updateRecipeTool.handler({ id: recipe.id })).rejects.toThrow('database unavailable');
});
