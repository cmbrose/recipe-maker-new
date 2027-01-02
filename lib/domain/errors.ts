export abstract class DomainError extends Error {
  abstract readonly code: string;
  abstract readonly title: string;
  abstract readonly status: number;
  readonly details?: Record<string, unknown>;

  protected constructor(message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

export class InvalidDocumentIdError extends DomainError {
  readonly code = 'invalid_document_id';
  readonly title = 'Validation Error';
  readonly status = 400;

  constructor(id: string) {
    super('ID must be a 24-character hexadecimal document ID', { id });
  }
}

export class RecipeNotFoundError extends DomainError {
  readonly code = 'recipe_not_found';
  readonly title = 'Not Found';
  readonly status = 404;

  constructor(id?: string) {
    super(id ? `Recipe with id '${id}' not found` : 'Recipe not found', id ? { id } : undefined);
  }
}

export class MenuNotFoundError extends DomainError {
  readonly code = 'menu_not_found';
  readonly title = 'Not Found';
  readonly status = 404;

  constructor(id?: string) {
    super(id ? `Menu with id '${id}' not found` : 'Menu not found', id ? { id } : undefined);
  }
}

export class RecipeUpdateIndexError extends DomainError {
  readonly code = 'recipe_update_index_out_of_bounds';
  readonly title = 'Validation Error';
  readonly status = 400;

  constructor(index: number, length: number) {
    super(`Update index ${index} is out of bounds for array of length ${length}`, { index, length });
  }
}

export class DuplicateRecipeSourceError extends DomainError {
  readonly code = 'duplicate_recipe_source';
  readonly title = 'Duplicate Recipe';
  readonly status = 409;

  constructor(recipeId: string) {
    super('A recipe from this URL already exists', { recipeId });
  }
}

export class MenuRecipeNotFoundError extends DomainError {
  readonly code = 'menu_recipe_not_found';
  readonly title = 'Not Found';
  readonly status = 404;

  constructor(recipeId: string) {
    super(`Recipe with id '${recipeId}' not found`, { recipeId });
  }
}
