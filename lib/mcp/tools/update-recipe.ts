/**
 * Update Recipe MCP Tool
 *
 * Allows updating an existing recipe by ID. Requires authentication.
 * For array-based properties, supports either replacing the entire array
 * or updating individual items by index.
 */

import { z } from 'zod';
import { updateRecipe, RecipeNotFoundError, RecipeUpdateIndexError } from '@/lib/services/recipe-service';
import type { MCPTool } from '../types';
import type { UpdateRecipeInput } from '@/types/recipe';
import { recipeBrowserUrlBuilder } from '../recipe-url';
import { HttpUrlSchema } from '@/lib/utils/validation';

// Zod schema for ingredient groups
const ingredientGroupSchema = z.object({
  name: z.string().optional().describe('Optional section name for this ingredient group (e.g., "Sauce", "Dough")'),
  ingredients: z.array(z.string()).min(1).describe('List of ingredients in this group'),
});

// Schema for updating an individual item in a string array by index
const stringItemUpdateSchema = z.object({
  index: z.number().int().nonnegative().describe('Zero-based index of the item to update'),
  value: z.string().describe('New value for the item at the given index'),
});

// Schema for updating an individual ingredient group by index
const ingredientGroupUpdateSchema = z.object({
  index: z.number().int().nonnegative().describe('Zero-based index of the ingredient group to update'),
  value: ingredientGroupSchema.describe('New ingredient group value at the given index'),
});

// Zod schema for type-safe arguments
const updateRecipeSchema = z.object({
  id: z.string().min(1).describe('ID of the recipe to update'),
  name: z.string().min(1).optional().describe('New name of the recipe'),
  prepTime: z.string().optional().describe('Preparation time (e.g., "15 mins", "1 hour")'),
  cookTime: z.string().optional().describe('Cooking time (e.g., "30 mins", "45 mins")'),
  totalTime: z.string().optional().describe('Total time (e.g., "1 hour 15 mins")'),
  servings: z.string().optional().describe('Number of servings (e.g., "4 servings", "8-10 cookies")'),
  sourceKind: z.enum(['url', 'manual']).optional().describe('Source type: "url" if from a website, "manual" if created manually'),
  previewUrl: HttpUrlSchema.optional().describe('Optional URL to a preview image'),
  source: HttpUrlSchema.optional().describe('Optional source URL if recipe came from a website'),

  // Array fields - full replacement
  ingredients: z.array(ingredientGroupSchema).optional().describe('Replace all ingredient groups with this new list'),
  directions: z.array(z.string()).optional().describe('Replace all directions with this new list'),
  tags: z.array(z.string()).optional().describe('Replace all tags with this new list'),
  notes: z.array(z.string()).optional().describe('Replace all notes with this new list'),

  // Array fields - individual item updates (applied after full replacement if both are provided)
  ingredientUpdates: z.array(ingredientGroupUpdateSchema).optional().describe('Update individual ingredient groups by zero-based index. Applied after full replacement if both are provided.'),
  directionUpdates: z.array(stringItemUpdateSchema).optional().describe('Update individual directions by zero-based index. Applied after full replacement if both are provided.'),
  tagUpdates: z.array(stringItemUpdateSchema).optional().describe('Update individual tags by zero-based index. Applied after full replacement if both are provided.'),
  noteUpdates: z.array(stringItemUpdateSchema).optional().describe('Update individual notes by zero-based index. Applied after full replacement if both are provided.'),
});

// Tool definition
export const updateRecipeTool: MCPTool<typeof updateRecipeSchema> = {
  name: 'update_recipe',
  description:
    'Update an existing recipe by ID. All fields are optional — only the provided fields will be changed. ' +
    'For array-based properties (ingredients, directions, tags, notes), you can either replace the entire array ' +
    'by providing the new full array, or update individual items by index using the corresponding *Updates fields ' +
    '(e.g., directionUpdates). If both are provided for the same property, the full array replacement is applied ' +
    'first, then the individual updates are applied on top of it.',
  inputSchema: updateRecipeSchema,
  handler: async (args) => {
    const input: UpdateRecipeInput = {
      id: args.id,
      ...(args.name !== undefined && { name: args.name }),
      ...(args.prepTime !== undefined && { prepTime: args.prepTime }),
      ...(args.cookTime !== undefined && { cookTime: args.cookTime }),
      ...(args.totalTime !== undefined && { totalTime: args.totalTime }),
      ...(args.servings !== undefined && { servings: args.servings }),
      ...(args.sourceKind !== undefined && { sourceKind: args.sourceKind }),
      ...(args.previewUrl !== undefined && { previewUrl: args.previewUrl }),
      ...(args.source !== undefined && { source: args.source }),
      ...(args.ingredients !== undefined && { ingredients: args.ingredients }),
      ...(args.directions !== undefined && { directions: args.directions }),
      ...(args.tags !== undefined && { tags: args.tags }),
      ...(args.notes !== undefined && { notes: args.notes }),
    };

    const urlForRecipe = recipeBrowserUrlBuilder();
    let recipe;
    try {
      recipe = await updateRecipe(input, {
        ingredientUpdates: args.ingredientUpdates,
        directionUpdates: args.directionUpdates,
        tagUpdates: args.tagUpdates,
        noteUpdates: args.noteUpdates,
      });
    } catch (error) {
      if (!(error instanceof RecipeNotFoundError) && !(error instanceof RecipeUpdateIndexError)) throw error;
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: error.message }) }],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            success: true,
            message: 'Recipe updated successfully',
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
  },
};
