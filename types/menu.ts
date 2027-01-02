// Menu type definitions
import type { Recipe } from './recipe';
import { z } from '@/lib/zod-client';
import { createDomainNameSchema, DocumentIdSchema } from './recipe';

export const MenuNameSchema = createDomainNameSchema('Menu name');
export const MenuRecipeIdsSchema = z.array(DocumentIdSchema).superRefine((ids, context) => {
  const seen = new Set<string>();
  for (const [index, id] of ids.entries()) {
    const normalized = id.toLowerCase();
    if (seen.has(normalized)) {
      context.addIssue({
        code: 'custom',
        path: [index],
        message: 'A menu cannot contain the same recipe more than once',
      });
    }
    seen.add(normalized);
  }
});
export const CreateMenuInputSchema = z.object({
  name: MenuNameSchema,
  recipeIds: MenuRecipeIdsSchema.optional(),
});
export const MenuChangesSchema = z.object({
  name: MenuNameSchema.optional(),
  recipeIds: MenuRecipeIdsSchema.optional(),
});
export const UpdateMenuInputSchema = MenuChangesSchema.extend({
  id: DocumentIdSchema,
});

/**
 * Menu entity - collection of recipes
 */
export interface Menu {
  id: string;
  name: string;
  recipeIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface MenuWithRecipes extends Menu {
  recipes: Recipe[];
}

/**
 * Menu creation input
 */
export type CreateMenuInput = z.infer<typeof CreateMenuInputSchema>;

/**
 * Menu update input
 */
export type MenuChanges = z.infer<typeof MenuChangesSchema>;

export type UpdateMenuInput = z.infer<typeof UpdateMenuInputSchema>;

/**
 * Add recipe to menu input
 */
export interface AddRecipeToMenuInput {
  menuId: string;
  recipeId: string;
}

/**
 * Remove recipe from menu input
 */
export interface RemoveRecipeFromMenuInput {
  menuId: string;
  recipeId: string;
}
