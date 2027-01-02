// POST /api/menus/[id]/recipes - Add recipe to menu
// PUT /api/menus/[id]/recipes - Reorder recipes in menu

import { NextRequest } from 'next/server';
import {
  addRecipeToMenu,
  reorderMenuRecipes,
} from '@/lib/services/menu-service';
import { AddRecipeToMenuSchema, ReorderMenuRecipesSchema } from '@/lib/utils/validation';
import {
  successResponse,
  validationErrorResponse,
  withErrorHandling,
} from '@/lib/utils/api-response';
import { requireAuth } from '@/lib/utils/auth';
import { readJsonBody } from '@/lib/utils/api-request';

interface RouteParams {
  params: Promise<{
    id: string;
  }>;
}

/**
 * POST /api/menus/[id]/recipes
 * Add a recipe to a menu
 */
export const POST = withErrorHandling(
  async (request: NextRequest, { params }: RouteParams) => {
    // Require authentication
    const authError = await requireAuth();
    if (authError) return authError;

    const { id } = await params;
    const body = await readJsonBody(request);

    // Validate input
    const validation = AddRecipeToMenuSchema.safeParse(body);
    if (!validation.success) {
      return validationErrorResponse(validation.error);
    }

    const menu = await addRecipeToMenu(id, validation.data.recipeId);
    return successResponse(menu);
  }
);

/**
 * PUT /api/menus/[id]/recipes
 * Reorder recipes in a menu
 */
export const PUT = withErrorHandling(
  async (request: NextRequest, { params }: RouteParams) => {
    // Require authentication
    const authError = await requireAuth();
    if (authError) return authError;

    const { id } = await params;
    const body = await readJsonBody(request);

    // Validate input
    const validation = ReorderMenuRecipesSchema.safeParse(body);
    if (!validation.success) {
      return validationErrorResponse(validation.error);
    }

    const menu = await reorderMenuRecipes(id, validation.data.recipeIds);
    return successResponse(menu);
  }
);
