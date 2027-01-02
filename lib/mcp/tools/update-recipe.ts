/**
 * Update Recipe MCP Tool
 *
 * Allows updating an existing recipe by ID. Requires authentication.
 * For array-based properties, supports either replacing the entire array
 * or updating individual items by index.
 */

import { z } from 'zod';
import { updateRecipe } from '@/lib/services/recipe-service';
import type { MCPTool } from '../types';
import type { UpdateRecipeInput } from '@/types/recipe';
import { recipeBrowserUrlBuilder } from '../recipe-url';
import { DocumentIdSchema, HttpUrlSchema } from '@/lib/domain/schemas';
import { domainErrorToMcpResult } from '../domain-errors';
import {
  IngredientGroupUpdateSchema as DomainIngredientGroupUpdateSchema,
  IngredientGroupSchema,
  RecipeChangesSchema,
  RecipeDirectionsSchema,
  RecipeIngredientsSchema,
  RecipeNameSchema,
  RecipeNotesSchema,
  RecipeOptionalTextSchema,
  RecipeTagsSchema,
  StringArrayItemUpdateSchema,
  SourceKindSchema,
} from '@/types/recipe';

// Schema for updating an individual item in a string array by index
const stringItemUpdateSchema = StringArrayItemUpdateSchema.extend({
  index: StringArrayItemUpdateSchema.shape.index.describe('Zero-based index of the item to update'),
  value: StringArrayItemUpdateSchema.shape.value.describe('New value for the item at the given index'),
});

// Schema for updating an individual ingredient group by index
const ingredientGroupUpdateSchema = DomainIngredientGroupUpdateSchema.extend({
  index: DomainIngredientGroupUpdateSchema.shape.index.describe('Zero-based index of the ingredient group to update'),
  value: IngredientGroupSchema.describe('New ingredient group value at the given index'),
});

// Zod schema for type-safe arguments
const updateRecipeSchema = RecipeChangesSchema.omit({ lastViewed: true }).extend({
  id: DocumentIdSchema.describe('ID of the recipe to update'),
  name: RecipeNameSchema.optional().describe('New name of the recipe'),
  prepTime: RecipeOptionalTextSchema.describe('Preparation time (e.g., "15 mins", "1 hour")'),
  cookTime: RecipeOptionalTextSchema.describe('Cooking time (e.g., "30 mins", "45 mins")'),
  totalTime: RecipeOptionalTextSchema.describe('Total time (e.g., "1 hour 15 mins")'),
  servings: RecipeOptionalTextSchema.describe('Number of servings (e.g., "4 servings", "8-10 cookies")'),
  sourceKind: SourceKindSchema.optional().describe('Source type: "url" if from a website, "manual" if created manually'),
  previewUrl: HttpUrlSchema.optional().describe('Optional URL to a preview image'),
  source: HttpUrlSchema.optional().describe('Optional source URL if recipe came from a website'),

  // Array fields - full replacement
  ingredients: RecipeIngredientsSchema.optional().describe('Replace all ingredient groups with this new list'),
  directions: RecipeDirectionsSchema.optional().describe('Replace all directions with this new list'),
  tags: RecipeTagsSchema.optional().describe('Replace all tags with this new list'),
  notes: RecipeNotesSchema.optional().describe('Replace all notes with this new list'),

  // Array fields - individual item updates (applied after full replacement if both are provided)
  ingredientUpdates: z.array(ingredientGroupUpdateSchema).optional().describe('Update individual ingredient groups by zero-based index. Applied after full replacement if both are provided.'),
  directionUpdates: z.array(stringItemUpdateSchema).optional().describe('Update individual directions by zero-based index. Applied after full replacement if both are provided.'),
  tagUpdates: z.array(stringItemUpdateSchema).optional().describe('Update individual tags by zero-based index. Applied after full replacement if both are provided.'),
  noteUpdates: z.array(stringItemUpdateSchema).optional().describe('Update individual notes by zero-based index. Applied after full replacement if both are provided.'),
});

// Tool definition
export const updateRecipeTool: MCPTool<typeof updateRecipeSchema> = {
  name: 'update_recipe',
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  description:
    'Update an existing recipe by ID. All fields are optional — only the provided fields will be changed. ' +
    'For array-based properties (ingredients, directions, tags, notes), you can either replace the entire array ' +
    'by providing the new full array, or update individual items by index using the corresponding *Updates fields ' +
    '(e.g., directionUpdates). If both are provided for the same property, the full array replacement is applied ' +
    'first, then the individual updates are applied on top of it. ' +
    'Before adding or replacing tags, call list_tags and reuse suitable existing names exactly. ' +
    'Avoid creating near duplicates or tags that do not add a useful category.',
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
      const result = domainErrorToMcpResult(error);
      if (result) return result;
      throw error;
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
