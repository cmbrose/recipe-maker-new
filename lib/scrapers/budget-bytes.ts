// Budget Bytes recipe scraper
// Scrapes recipes from budgetbytes.com using WPRM (WP Recipe Maker) plugin structure

import * as cheerio from 'cheerio';
import type { RecipeScraperResult } from '@/types/scraper';
import { cleanText } from './utils';
import {
  extractWprmDirections,
  extractWprmImage,
  extractWprmIngredients,
  extractWprmTime,
} from './wprm';

export async function scrapeBudgetBytes(
  html: string,
): Promise<RecipeScraperResult> {
  const $ = cheerio.load(html);

  // Find the recipe container
  const root = $('.wprm-recipe-container .wprm-recipe').first();

  if (!root.length) {
    throw new Error('Recipe container not found');
  }

  // Extract name
  const name = cleanText(root.find('h2.wprm-recipe-name').text());
  if (!name) {
    throw new Error('Recipe name not found');
  }

  // Extract times
  const prepTime = extractWprmTime($, root, 'prep');
  const cookTime = extractWprmTime($, root, 'cook');
  // Extract servings
  const servings = root
    .find('.wprm-recipe-servings-container .wprm-recipe-servings-adjustable-text')
    .text();

  // Extract preview image
  const previewUrl = extractWprmImage($, root, [
    '.wprm-recipe-image-container .wprm-recipe-image img',
    '.wprm-container-float-right .wprm-recipe-image img',
  ]);

  // Extract ingredients (grouped)
  const ingredients = extractWprmIngredients($, root);

  // Extract directions
  const directions = extractWprmDirections($, root, { continueOnEmptyList: false });

  return {
    name,
    prepTime,
    cookTime,
    servings,
    ingredients,
    directions,
    previewUrl,
  };
}
