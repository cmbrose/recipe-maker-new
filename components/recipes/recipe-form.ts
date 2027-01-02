import { z } from '@/lib/zod-client';
import type { UpdateRecipeInput } from '@/types/recipe';
import {
  RecipeNameSchema,
  RecipeNotesSchema,
  RecipeOptionalTextSchema,
  RecipeTagsSchema,
  RecipeUrlFieldSchema,
} from '@/types/recipe';

export const recipeSchema = z.object({
  name: RecipeNameSchema,
  prepTime: RecipeOptionalTextSchema,
  cookTime: RecipeOptionalTextSchema,
  totalTime: RecipeOptionalTextSchema,
  servings: RecipeOptionalTextSchema,
  previewUrl: RecipeUrlFieldSchema,
  source: RecipeUrlFieldSchema,
  tags: RecipeTagsSchema,
  notes: RecipeNotesSchema,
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
    ingredients: data.ingredientGroups
      .map(group => ({ ...group, ingredients: group.ingredients.filter(item => item.trim() !== '') }))
      .filter(group => group.ingredients.length > 0),
    directions: data.directions.filter(direction => direction.trim() !== ''),
    tags: data.tags,
    notes: data.notes,
  };
}
