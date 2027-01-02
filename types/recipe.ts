// Core type definitions for Recipe Maker
import { z } from '@/lib/zod-client';

export const DocumentIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, 'ID must be a 24-character hexadecimal document ID');
export const SourceKindSchema = z.enum(['url', 'manual']);
export function createDomainNameSchema(label: string) {
  return z.string()
    .min(1, `${label} is required`)
    .max(200, 'Name is too long')
    .refine(value => value.trim().length > 0, `${label} is required`);
}
export const RecipeNameSchema = createDomainNameSchema('Recipe name');
export const HttpUrlSchema = z.url({ protocol: /^https?$/ });
export const RecipeUrlFieldSchema = HttpUrlSchema.optional().or(z.literal(''));
export const RecipeOptionalTextSchema = z.string().optional();

export const IngredientGroupSchema = z.object({
  name: z.string().optional(),
  ingredients: z.array(z.string().refine(value => value.trim().length > 0, 'Ingredient cannot be empty'))
    .min(1, 'Ingredient group cannot be empty'),
});
export const RecipeIngredientsSchema = z.array(IngredientGroupSchema)
  .min(1, 'At least one ingredient group is required')
  .refine(
    groups => groups.some(group => group.ingredients.some(ingredient => ingredient.trim() !== '')),
    'At least one ingredient is required',
  );
export const RecipeDirectionsSchema = z.array(
  z.string().refine(value => value.trim().length > 0, 'Direction cannot be empty'),
).min(1, 'At least one direction is required');
export const RecipeTagsSchema = z.array(z.string());
export const RecipeNotesSchema = z.array(z.string());

export const StringArrayItemUpdateSchema = z.object({
  index: z.number().int().nonnegative(),
  value: z.string().refine(value => value.trim().length > 0, 'Value cannot be empty'),
});
export const IngredientGroupUpdateSchema = z.object({
  index: z.number().int().nonnegative(),
  value: IngredientGroupSchema,
});
export const RecipeArrayUpdatesSchema = z.object({
  ingredientUpdates: z.array(IngredientGroupUpdateSchema).optional(),
  directionUpdates: z.array(StringArrayItemUpdateSchema).optional(),
  tagUpdates: z.array(StringArrayItemUpdateSchema).optional(),
  noteUpdates: z.array(StringArrayItemUpdateSchema).optional(),
});
export type RecipeArrayUpdates = z.infer<typeof RecipeArrayUpdatesSchema>;

export const RecipeInputFieldsSchema = {
  name: RecipeNameSchema,
  prepTime: RecipeOptionalTextSchema,
  cookTime: RecipeOptionalTextSchema,
  totalTime: RecipeOptionalTextSchema,
  servings: RecipeOptionalTextSchema,
  ingredients: RecipeIngredientsSchema,
  directions: RecipeDirectionsSchema,
  previewUrl: RecipeUrlFieldSchema,
  source: RecipeUrlFieldSchema,
  sourceKind: SourceKindSchema,
  tags: RecipeTagsSchema.optional(),
  notes: RecipeNotesSchema.optional(),
};

export const CreateRecipeInputSchema = z.object(RecipeInputFieldsSchema);
export const RecipeChangesSchema = z.object({
  ...RecipeInputFieldsSchema,
  lastViewed: z.union([z.string().datetime(), z.date()]).optional(),
}).partial();
export const UpdateRecipeInputSchema = RecipeChangesSchema.extend({
  id: DocumentIdSchema,
});

/**
 * Ingredient group - allows organizing ingredients by section
 * e.g., "For the sauce", "For the dough"
 */
export type IngredientGroup = z.infer<typeof IngredientGroupSchema>;

/**
 * Source kind for recipe creation
 */
export type SourceKind = z.infer<typeof SourceKindSchema>;

/**
 * Complete recipe entity
 */
export interface Recipe {
  id: string;
  name: string;
  prepTime?: string;        // minutes
  cookTime?: string;        // minutes
  totalTime?: string;       // minutes
  servings?: string;
  ingredients: IngredientGroup[];
  directions: string[];
  previewUrl?: string;
  source?: string;          // Original URL
  sourceKind: SourceKind;
  tags: string[];
  notes: string[];
  lastViewed?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Recipe creation input (without generated fields)
 */
export type CreateRecipeInput = z.infer<typeof CreateRecipeInputSchema>;

/**
 * Fields accepted when updating a recipe
 */
export type RecipeChanges = z.infer<typeof RecipeChangesSchema>;

export type UpdateRecipeInput = z.infer<typeof UpdateRecipeInputSchema>;

/**
 * Recipe filter options
 */
export type RecipeSort = 'name-asc' | 'name-desc' | 'created-asc' | 'created-desc' | 'viewed-asc' | 'viewed-desc';

export interface RecipeFilters {
  search?: string;     // Search in name
  tags?: string[];     // Filter by tags (AND logic)
  sourceKind?: SourceKind;
  sort?: RecipeSort;
  page?: number;
  limit?: number;
}

/**
 * Paginated recipe result
 */
export interface RecipeListResult {
  recipes: Recipe[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
