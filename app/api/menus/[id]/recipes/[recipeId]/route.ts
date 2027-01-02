// DELETE /api/menus/[id]/recipes/[recipeId] - Remove recipe from menu

import { NextRequest } from 'next/server';
import { removeRecipeFromMenu } from '@/lib/services/menu-service';
import {
  successResponse,
  withErrorHandling,
} from '@/lib/utils/api-response';
import { requireAuth } from '@/lib/utils/auth';

interface RouteParams {
  params: Promise<{
    id: string;
    recipeId: string;
  }>;
}

/**
 * DELETE /api/menus/[id]/recipes/[recipeId]
 * Remove a recipe from a menu
 */
export const DELETE = withErrorHandling(
  async (request: NextRequest, { params }: RouteParams) => {
    // Require authentication
    const authError = await requireAuth();
    if (authError) return authError;

    const { id, recipeId } = await params;
    const menu = await removeRecipeFromMenu(id, recipeId);
    return successResponse(menu);
  }
);
