// GET /api/recipes/search - Advanced search with query syntax

import { NextRequest } from 'next/server';
import { searchRecipesByQuery } from '@/lib/services/recipe-service';
import {
  successResponse,
  errorResponse,
  withErrorHandling,
} from '@/lib/utils/api-response';
import { RecipeFiltersSchema } from '@/lib/utils/validation';
import { parseRecipeFilters } from '@/lib/utils/recipe-filters';

/**
 * GET /api/recipes/search?q=tag:dinner chicken
 * Search recipes using advanced query syntax
 * Supports: "tag:dinner tag:quick chicken soup"
 */
export const GET = withErrorHandling(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q');

  if (!query) {
    return errorResponse(
      'Missing Query',
      'Query parameter "q" is required',
      400
    );
  }

  const rawFilters = parseRecipeFilters(searchParams);
  const validation = RecipeFiltersSchema.safeParse(rawFilters);
  if (!validation.success) {
    return errorResponse('Validation Error', 'Invalid recipe search filters', 400);
  }

  const result = await searchRecipesByQuery(query, validation.data);

  return successResponse(result);
});
