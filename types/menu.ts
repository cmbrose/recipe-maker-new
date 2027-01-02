// Menu type definitions
import type { Recipe } from './recipe';
import { z } from '@/lib/zod-client';
import { DocumentIdSchema, domainNameSchema, UniqueDocumentIdsSchema } from '@/lib/domain/schemas';

export const MenuNameSchema = domainNameSchema('Menu name');
export const CreateMenuInputSchema = z.object({
  name: MenuNameSchema,
  recipeIds: UniqueDocumentIdsSchema.optional(),
});
export const MenuChangesSchema = z.object({
  name: MenuNameSchema.optional(),
  recipeIds: UniqueDocumentIdsSchema.optional(),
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
