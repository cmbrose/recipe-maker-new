import { recipeFormToUpdate, type RecipeFormValues } from '../recipe-form';

it('sends cleared optional inputs explicitly while preserving recipe contents', () => {
  const form: RecipeFormValues = {
    name: 'Soup', prepTime: '', cookTime: '', totalTime: '', servings: '',
    previewUrl: '', source: '', ingredientGroups: [{ ingredients: ['water'] }],
    directions: ['Boil'], tags: [], notes: [],
  };
  expect(recipeFormToUpdate(form)).toEqual({
    name: 'Soup', prepTime: '', cookTime: '', totalTime: '', servings: '',
    previewUrl: '', source: '', ingredients: [{ ingredients: ['water'] }],
    directions: ['Boil'], tags: [], notes: [],
  });
  expect(JSON.stringify(recipeFormToUpdate(form))).toContain('"previewUrl":""');
});
