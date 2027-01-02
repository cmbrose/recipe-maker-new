/**
 * Create Recipe MCP Tool
 * 
 * Allows creating a new recipe. Requires authentication.
 */

import { createRecipe, markRecipeAsViewed } from '@/lib/services/recipe-service';
import type { MCPTool } from '../types';
import type { CreateRecipeInput } from '@/types/recipe';
import { recipeBrowserUrlBuilder } from '../recipe-url';
import { HttpUrlSchema } from '@/lib/domain/schemas';
import {
  CreateRecipeInputSchema,
  RecipeIngredientsSchema,
  RecipeNameSchema,
  RecipeNotesSchema,
  RecipeOptionalTextSchema,
  RecipeTagsSchema,
  SourceKindSchema,
} from '@/types/recipe';
import { domainErrorToMcpResult } from '../domain-errors';

// Zod schema for type-safe arguments
const createRecipeSchema = CreateRecipeInputSchema.extend({
  name: RecipeNameSchema.describe('Name of the recipe'),
  prepTime: RecipeOptionalTextSchema.describe('Preparation time (e.g., "15 mins", "1 hour")'),
  cookTime: RecipeOptionalTextSchema.describe('Cooking time (e.g., "30 mins", "45 mins")'),
  totalTime: RecipeOptionalTextSchema.describe('Total time (e.g., "1 hour 15 mins")'),
  servings: RecipeOptionalTextSchema.describe('Number of servings (e.g., "4 servings", "8-10 cookies")'),
  ingredients: RecipeIngredientsSchema.describe('Ingredient groups. Each group can have an optional name and a list of non-empty ingredients'),
  directions: CreateRecipeInputSchema.shape.directions.describe('Step-by-step cooking directions'),
  previewUrl: HttpUrlSchema.optional().describe('Optional URL to a preview image'),
  source: HttpUrlSchema.optional().describe('Optional source URL if recipe came from a website'),
  sourceKind: SourceKindSchema.default('manual').describe('Source type: "url" if from a website, "manual" if created manually'),
  tags: RecipeTagsSchema.optional().default([]).describe('Optional tags for categorization. Use exact names from list_tags when a suitable tag exists; omit tags if none are useful.'),
  notes: RecipeNotesSchema.optional().default([]).describe('Optional notes about the recipe'),
});

// Tool definition
export const createRecipeTool: MCPTool<typeof createRecipeSchema> = {
  name: 'create_recipe',
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  description: 'Create a new recipe and return its assigned ID. Requires authentication. ' +
    'Before choosing tags, call list_tags and reuse the exact spelling and casing of suitable existing tags. ' +
    'Avoid near duplicates and speculative tags; create a new tag only when it adds a useful category not already covered.',
  inputSchema: createRecipeSchema,
  handler: async (args) => {
    const urlForRecipe = recipeBrowserUrlBuilder();
    // Args are automatically typed as z.infer<typeof createRecipeSchema>
    const input: CreateRecipeInput = {
      name: args.name,
      prepTime: args.prepTime,
      cookTime: args.cookTime,
      totalTime: args.totalTime,
      servings: args.servings,
      ingredients: args.ingredients,
      directions: args.directions,
      previewUrl: args.previewUrl,
      source: args.source,
      sourceKind: args.sourceKind,
      tags: args.tags,
      notes: args.notes,
    };

    try {
      const recipe = await createRecipe(input);
      await markRecipeAsViewed(recipe.id);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              success: true,
              message: 'Recipe created successfully',
              recipe: {
                id: recipe.id,
                name: recipe.name,
                tags: recipe.tags,
                sourceKind: recipe.sourceKind,
                browserUrl: urlForRecipe(recipe.id),
              },
            }, null, 2),
          },
        ],
      };
    } catch (error) {
      const result = domainErrorToMcpResult(error);
      if (result) return result;
      throw error;
    }
  },
};
