// Menu type definitions
import type { Recipe } from './recipe';

/**
 * Menu timestamps are JSON strings at the API boundary and Dates in services.
 */
export interface Menu<Timestamp extends string | Date = string> {
  id: string;
  name: string;
  recipeIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MenuWithRecipes<Timestamp extends string | Date = string> extends Menu<Timestamp> {
  recipes: Recipe<Timestamp>[];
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
