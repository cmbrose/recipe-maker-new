/**
 * List Recipes MCP Tool
 * 
 * Allows querying recipes with filtering, sorting, and pagination.
 */

import { z } from 'zod';
import { getRecipe } from '@/lib/services/recipe-service';
import type { MCPTool } from '../types';
import { RecipeNotFoundError } from '@/lib/domain/errors';
import { domainErrorToMcpResult } from '../domain-errors';

// Zod schema for type-safe arguments
const getRecipeSchema = z.object({
  id: z.string().describe('ID of the recipe to retrieve'),
});

// Tool definition
export const getRecipeTool: MCPTool<typeof getRecipeSchema> = {
  name: 'get_recipe',
  annotations: { readOnlyHint: true, openWorldHint: false },
  description: 'Retrieve the full details of a single recipe by its ID. The ID can be obtained from the list_recipes tool.',
  inputSchema: getRecipeSchema,
  handler: async (args) => {
    let recipe;
    try {
      recipe = await getRecipe(args.id);
    } catch (error) {
      const result = domainErrorToMcpResult(error);
      if (result) return result;
      throw error;
    }

    if (!recipe) {
      return domainErrorToMcpResult(new RecipeNotFoundError(args.id));
    }

    // Return result in MCP format
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(recipe, null, 2),
        },
      ],
    };
  },
};
