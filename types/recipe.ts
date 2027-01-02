// Core type definitions for Recipe Maker

/**
 * Ingredient group - allows organizing ingredients by section
 * e.g., "For the sauce", "For the dough"
 */
export interface IngredientGroup {
  name?: string;  // Optional group name
  ingredients: string[]; // List of ingredients
}

/**
 * Source kind for recipe creation
 */
export type SourceKind = 'url' | 'manual';

/**
 * Recipe timestamps are JSON strings at the API boundary and Dates in services.
 */
export interface Recipe<Timestamp extends string | Date = string> {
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
  lastViewed?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Recipe creation input (without generated fields)
 */
export interface CreateRecipeInput {
  name: string;
  prepTime?: string;
  cookTime?: string;
  totalTime?: string;
  servings?: string;
  ingredients: IngredientGroup[];
  directions: string[];
  previewUrl?: string;
  source?: string;
  sourceKind: SourceKind;
  tags?: string[];
  notes?: string[];
}

/**
 * Fields accepted when updating a recipe
 */
export interface RecipeChanges {
  name?: string;
  prepTime?: string;
  cookTime?: string;
  totalTime?: string;
  servings?: string;
  ingredients?: IngredientGroup[];
  directions?: string[];
  previewUrl?: string;
  source?: string;
  sourceKind?: SourceKind;
  tags?: string[];
  notes?: string[];
  lastViewed?: Date | string;
}

export interface UpdateRecipeInput extends RecipeChanges {
  id: string;
}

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
export interface RecipeListResult<Timestamp extends string | Date = string> {
  recipes: Recipe<Timestamp>[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
