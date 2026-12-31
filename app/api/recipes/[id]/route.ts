// GET /api/recipes/[id] - Get single recipe
// PUT /api/recipes/[id] - Update recipe
// DELETE /api/recipes/[id] - Delete recipe

import { NextRequest } from 'next/server';
import {
  getRecipe,
  updateRecipe,
  deleteRecipe,
  markRecipeAsViewed,
} from '@/lib/services/recipe-service';
import { UpdateRecipeSchema } from '@/lib/utils/validation';
import {
  successResponse,
  notFoundResponse,
  validationErrorResponse,
  withErrorHandling,
} from '@/lib/utils/api-response';
import { getAllowedSession, requireAuth } from '@/lib/utils/auth';
import { readJsonBody } from '@/lib/utils/api-request';

interface RouteParams {
  params: Promise<{
    id: string;
  }>;
}

/**
 * GET /api/recipes/[id]
 * Get a single recipe by ID; marks it as viewed for signed-in users
 */
export const GET = withErrorHandling(
  async (request: NextRequest, { params }: RouteParams) => {
    const { id } = await params;
    const recipe = await getRecipe(id);

    if (!recipe) {
      return notFoundResponse('Recipe', id);
    }

    // Only signed-in views count, so bots don't skew "recently viewed" (async, don't wait)
    if (await getAllowedSession()) {
      markRecipeAsViewed(id).catch(console.error);
    }

    return successResponse(recipe);
  }
);

/**
 * PUT /api/recipes/[id]
 * Update a recipe
 */
export const PUT = withErrorHandling(
  async (request: NextRequest, { params }: RouteParams) => {
    // Require authentication
    const authError = await requireAuth();
    if (authError) return authError;

    const { id } = await params;
    const body = await readJsonBody(request);

    // Validate input
    const validation = UpdateRecipeSchema.safeParse(
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? { ...body, id }
        : body
    );

    if (!validation.success) {
      return validationErrorResponse(validation.error);
    }

    // Check if recipe exists
    const existing = await getRecipe(id);
    if (!existing) {
      return notFoundResponse('Recipe', id);
    }

    // Update recipe
    const recipe = await updateRecipe(validation.data);

    return successResponse(recipe);
  }
);

/**
 * DELETE /api/recipes/[id]
 * Delete a recipe
 */
export const DELETE = withErrorHandling(
  async (request: NextRequest, { params }: RouteParams) => {
    // Require authentication
    const authError = await requireAuth();
    if (authError) return authError;

    const { id } = await params;
    // Check if recipe exists
    const existing = await getRecipe(id);
    if (!existing) {
      return notFoundResponse('Recipe', id);
    }

    // Delete recipe
    await deleteRecipe(id);

    return successResponse({ success: true, id });
  }
);
