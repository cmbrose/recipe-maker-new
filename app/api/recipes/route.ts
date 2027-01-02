// GET /api/recipes - List recipes with filtering and pagination
// POST /api/recipes - Create a new recipe

import { NextRequest } from 'next/server';
import { listRecipes, createRecipe } from '@/lib/services/recipe-service';
import { CreateRecipeSchema, RecipeFiltersSchema } from '@/lib/utils/validation';
import {
  successResponse,
  validationErrorResponse,
  withErrorHandling,
} from '@/lib/utils/api-response';
import { requireAuth } from '@/lib/utils/auth';
import { readJsonBody } from '@/lib/utils/api-request';
import { parseRecipeFilters } from '@/lib/utils/recipe-filters';

/**
 * GET /api/recipes
 * List recipes with optional filtering, sorting, and pagination
 */
export const GET = withErrorHandling(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);

  // Preserve repeated and comma-separated tags while validating all filters centrally.
  const rawFilters = parseRecipeFilters(searchParams);
  const validation = RecipeFiltersSchema.safeParse(rawFilters);
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  // Fetch recipes
  const result = await listRecipes(validation.data);

  return successResponse(result);
});

/**
 * POST /api/recipes
 * Create a new recipe manually
 */
export const POST = withErrorHandling(async (request: NextRequest) => {
  // Require authentication
  const authError = await requireAuth();
  if (authError) return authError;

  const body = await readJsonBody(request);

  // Validate input
  const validation = CreateRecipeSchema.safeParse(body);
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  // Create recipe
  const recipe = await createRecipe(validation.data);

  return successResponse(recipe, 201);
});
