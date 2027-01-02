// Menu type definitions
import type { Recipe } from './recipe';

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
export interface CreateMenuInput {
  name: string;
  recipeIds?: string[];
}

/**
 * Menu update input
 */
export interface MenuChanges {
  name?: string;
  recipeIds?: string[];
}

export interface UpdateMenuInput extends MenuChanges {
  id: string;
}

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
