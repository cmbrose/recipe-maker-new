// Validation utilities using Zod

import { z } from 'zod';
import {
  CreateRecipeInputSchema,
  UpdateRecipeInputSchema,
} from '@/types/recipe';
import {
  CreateMenuInputSchema,
  UpdateMenuInputSchema,
} from '@/types/menu';
import { DocumentIdSchema, HttpUrlSchema, UniqueDocumentIdsSchema } from '@/lib/domain/schemas';

export { HttpUrlSchema };
export const CreateRecipeSchema = CreateRecipeInputSchema;
export const UpdateRecipeSchema = UpdateRecipeInputSchema;

/**
 * Recipe filters schema
 */
export const RecipeFiltersSchema = z.object({
  search: z.string().optional(),
  tags: z.array(z.string()).optional(),
  sourceKind: z.enum(['url', 'manual']).optional(),
  sort: z.enum([
    'name-asc',
    'name-desc',
    'created-asc',
    'created-desc',
    'viewed-asc',
    'viewed-desc',
  ]).optional(),
  page: z.number().int().positive().optional(),
  limit: z.number().int().positive().max(100).optional(),
});

export const CreateMenuSchema = CreateMenuInputSchema;
export const UpdateMenuSchema = UpdateMenuInputSchema;
export const AddRecipeToMenuSchema = z.object({
  recipeId: DocumentIdSchema,
});
export const ReorderMenuRecipesSchema = z.object({
  recipeIds: UniqueDocumentIdsSchema.refine(ids => ids.length > 0, 'At least one recipe ID is required'),
});

/**
 * URL validation
 */
/** Parses a positive integer query parameter, clamped to max */
export function intParam(value: string | null, fallback: number, max: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return parsed > 0 ? Math.min(parsed, max) : fallback;
}

export const UrlSchema = HttpUrlSchema;

/**
 * Validate and parse data with a schema
 */
export function validate<T>(schema: z.ZodSchema<T>, data: unknown): T {
  return schema.parse(data);
}

/**
 * Safely validate and parse data, returning errors if validation fails
 */
export function safeValidate<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): { success: true; data: T } | { success: false; error: z.ZodError } {
  const result = schema.safeParse(data);

  if (result.success) {
    return { success: true, data: result.data };
  }

  return { success: false, error: result.error };
}
