// GET /api/recipes/tags - Get all unique tags

import { getAllTags } from '@/lib/services/recipe-service';
import { removeTag } from '@/lib/services/tag-service';
import { successResponse, withErrorHandling } from '@/lib/utils/api-response';
import { requireAuth } from '@/lib/utils/auth';
import { readJsonBody } from '@/lib/utils/api-request';
import { z } from 'zod';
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
  const { tag } = z.object({ tag: z.string().min(1) }).parse(await readJsonBody(request));
  await removeTag(tag);
  return successResponse({ success: true });
});
