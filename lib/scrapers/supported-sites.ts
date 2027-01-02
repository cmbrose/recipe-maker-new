export const SUPPORTED_RECIPE_SITES = [
  { domain: 'allrecipes.com', name: 'AllRecipes' },
  { domain: 'budgetbytes.com', name: 'Budget Bytes' },
  { domain: 'skinnytaste.com', name: 'Skinny Taste' },
  { domain: 'halfbakedharvest.com', name: 'Half Baked Harvest' },
  { domain: 'loveandlemons.com', name: 'Love and Lemons' },
  { domain: 'sallysbakingaddiction.com', name: "Sally's Baking Addiction" },
  { domain: 'kingarthurbaking.com', name: 'King Arthur Baking' },
  { domain: 'minimalistbaker.com', name: 'Minimalist Baker' },
  { domain: 'yummytoddlerfood.com', name: 'Yummy Toddler Food' },
] as const;

export type SupportedRecipeDomain = (typeof SUPPORTED_RECIPE_SITES)[number]['domain'];
