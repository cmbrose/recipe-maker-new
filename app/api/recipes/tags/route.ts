// GET /api/recipes/tags - Get all unique tags

import { getAllTags } from '@/lib/services/recipe-service';
import { removeTag } from '@/lib/services/tag-service';
import { successResponse, withErrorHandling } from '@/lib/utils/api-response';
import { requireAuth } from '@/lib/utils/auth';
import { readJsonBody } from '@/lib/utils/api-request';
import { DeleteTagInputSchema } from '@/types/tag';
import type { NextRequest } from 'next/server';

/**
 * GET /api/recipes/tags
 * Get the persistent tag catalog.
 */
export const GET = withErrorHandling(async () => {
  const tags = await getAllTags();
  return successResponse(tags);
});

export const DELETE = withErrorHandling(async (request: NextRequest) => {
  const authError = await requireAuth();
  if (authError) return authError;
  const { tag } = DeleteTagInputSchema.parse(await readJsonBody(request));
  await removeTag(tag);
  return successResponse({ success: true });
});
