/**
 * Tests for the create_recipe MCP tool
 */

import { createRecipeTool } from '../tools/create-recipe';
import type { Recipe } from '@/types/recipe';

// Mock the recipe service
jest.mock('@/lib/services/recipe-service', () => ({
  createRecipe: jest.fn(),
  markRecipeAsViewed: jest.fn(),
}));

import { createRecipe, markRecipeAsViewed } from '@/lib/services/recipe-service';

const mockCreateRecipe = createRecipe as jest.MockedFunction<typeof createRecipe>;
const mockMarkRecipeAsViewed = markRecipeAsViewed as jest.MockedFunction<typeof markRecipeAsViewed>;
const createdRecipeId = 'c'.repeat(24);

const createdRecipe: Recipe = {
  id: createdRecipeId,
  name: 'Chocolate Chip Cookies',
  ingredients: [{ name: 'Main', ingredients: ['2 cups flour', '1 cup sugar'] }],
  directions: ['Mix ingredients', 'Bake at 375°F for 10 mins'],
  sourceKind: 'manual',
  tags: ['dessert', 'quick'],
  notes: [],
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-01-01'),
};

const validArgs = {
  name: 'Chocolate Chip Cookies',
  ingredients: [{ name: 'Main', ingredients: ['2 cups flour', '1 cup sugar'] }],
  directions: ['Mix ingredients', 'Bake at 375°F for 10 mins'],
  sourceKind: 'manual' as const,
  tags: ['dessert', 'quick'],
  notes: [],
};

it.each(['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://example.com/image'])(
  'rejects unsafe URL scheme %s in create arguments',
  (url) => {
    for (const field of ['source', 'previewUrl']) {
      expect(createRecipeTool.inputSchema.safeParse({ ...validArgs, [field]: url }).success).toBe(false);
    }
  }
);

beforeEach(() => {
  process.env.MCP_AUTH_ISSUER = 'https://issuer.example.com/';
  process.env.MCP_RESOURCE_URL = 'https://staging.example.com/api/mcp';
  jest.clearAllMocks();
  mockCreateRecipe.mockResolvedValue(createdRecipe);
  mockMarkRecipeAsViewed.mockResolvedValue(undefined);
});

afterAll(() => {
  delete process.env.MCP_AUTH_ISSUER;
  delete process.env.MCP_RESOURCE_URL;
});

describe('create_recipe tool', () => {
  describe('tool metadata', () => {
    it('has the correct name', () => {
      expect(createRecipeTool.name).toBe('create_recipe');
    });

    it('has a description', () => {
      expect(createRecipeTool.description).toBeTruthy();
    });
  });

  describe('successful creation', () => {
    it('creates a recipe and returns success', async () => {
      const result = await createRecipeTool.handler(validArgs);

      expect(result.isError).toBeUndefined();
      const body = JSON.parse(result.content[0].text);
      expect(body.success).toBe(true);
      expect(body.message).toContain('created');
      expect(body.recipe.id).toBe(createdRecipeId);
      expect(body.recipe.name).toBe('Chocolate Chip Cookies');
    });

    it('marks the recipe as viewed after creation', async () => {
      await createRecipeTool.handler(validArgs);

      expect(mockMarkRecipeAsViewed).toHaveBeenCalledWith(createdRecipeId);
    });

    it('marks the recipe as viewed after createRecipe resolves', async () => {
      const callOrder: string[] = [];
      mockCreateRecipe.mockImplementation(async () => {
        callOrder.push('createRecipe');
        return createdRecipe;
      });
      mockMarkRecipeAsViewed.mockImplementation(async () => {
        callOrder.push('markRecipeAsViewed');
      });

      await createRecipeTool.handler(validArgs);

      expect(callOrder).toEqual(['createRecipe', 'markRecipeAsViewed']);
    });

    it('includes the browser URL in the response', async () => {
      const result = await createRecipeTool.handler(validArgs);

      const body = JSON.parse(result.content[0].text);
      expect(body.recipe.browserUrl).toBe(`https://staging.example.com/recipes/${createdRecipeId}`);
    });
  });
});
