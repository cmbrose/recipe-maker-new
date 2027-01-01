import { z } from '@/lib/zod-client';
import type { UpdateRecipeInput } from '@/types/recipe';

export const recipeSchema = z.object({
  name: z.string().min(1, 'Recipe name is required').max(200, 'Name is too long'),
  prepTime: z.coerce.string().optional(),
  cookTime: z.coerce.string().optional(),
  totalTime: z.coerce.string().optional(),
  servings: z.coerce.string().optional(),
  previewUrl: z.union([z.url(), z.literal('')]).optional(),
  source: z.union([z.url(), z.literal('')]).optional(),
  tags: z.array(z.string()),
  notes: z.array(z.string()),
  ingredientGroups: z.array(z.object({
    name: z.string().optional(),
    ingredients: z.array(z.string()),
  })).refine(
    groups => groups.some(group => group.ingredients.some(item => item.trim() !== '')),
    { message: 'At least one ingredient is required' },
  ),
  directions: z.array(z.string()).refine(
    directions => directions.some(direction => direction.trim() !== ''),
    { message: 'At least one direction is required' },
  ),
});

export type RecipeFormValues = z.infer<typeof recipeSchema>;

export function recipeFormToUpdate(data: RecipeFormValues): Omit<UpdateRecipeInput, 'id'> {
  return {
    name: data.name,
    prepTime: data.prepTime ?? '',
    cookTime: data.cookTime ?? '',
    totalTime: data.totalTime ?? '',
    servings: data.servings ?? '',
    previewUrl: data.previewUrl ?? '',
    source: data.source ?? '',
    ingredients: data.ingredientGroups,
    directions: data.directions,
    tags: data.tags,
    notes: data.notes,
  };
}
