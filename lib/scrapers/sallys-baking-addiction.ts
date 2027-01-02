// Sally's Baking Addiction recipe scraper
// Uses Tasty Recipes plugin structure

import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { RecipeScraperResult } from '@/types/scraper';
import {
  cleanText,
  createDirections,
  getBestImageUrl,
} from './utils';
import type { IngredientGroup } from '@/types/recipe';

export async function scrapeSallysBakingAddiction(
  html: string,
): Promise<RecipeScraperResult> {
  const $ = cheerio.load(html);

  // Find the recipe container
  const root = $('.tasty-recipes').first();

  if (!root.length) {
    throw new Error('Recipe container not found');
  }

  // Extract name
  const name = cleanText(root.find('h2.tasty-recipes-title').text());
  if (!name) {
    throw new Error('Recipe name not found');
  }

  // Extract times
  const prepTime = root.find('.tasty-recipes-prep-time').text();
  const cookTime = root.find('.tasty-recipes-cook-time').text();
  // Extract servings
  const servings = root.find('.tasty-recipes-yield').text();

  // Extract preview image
  const imgElement = root.find('.tasty-recipes-image img').first();
  const previewUrl = imgElement.length ? getBestImageUrl($, imgElement) : undefined;

  // Extract ingredients (grouped)
  const ingredients = extractIngredients($, root);

  // Extract directions
  const directions = extractDirections($, root);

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

function extractIngredients(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>
): Array<IngredientGroup> {
  const groups: Array<IngredientGroup> = [];
  let currentGroupName: string | undefined;

  const ingredientsBody = root.find('.tasty-recipes-ingredients-body').first();

  ingredientsBody.children().each((_, elem) => {
    const $elem = $(elem);

    if (elem.tagName === 'h4') {
      // This is a group header
      currentGroupName = cleanText($elem.text());
    } else if (elem.tagName === 'ul') {
      // This is a list of ingredients
      const items: string[] = [];
      $elem.find('li').each((_, li) => {
        const text = cleanText($(li).text());
        if (text) {
          items.push(text.charAt(0).toUpperCase() + text.slice(1));
        }
      });

      if (items.length > 0) {
        groups.push({
          name: currentGroupName,
          ingredients: items,
        });
      }

      currentGroupName = undefined;
    }
  });

  return groups.length > 0 ? groups : [{ ingredients: [] }];
}

function extractDirections(
  $: cheerio.CheerioAPI,
  root: cheerio.Cheerio<AnyNode>
): string[] {
  const steps: string[] = [];

  const list = root.find('.tasty-recipes-instructions-body ol').first();

  if (list.length) {
    list.find('li').each((_, li) => {
      let text = cleanText($(li).text());

      // Remove any leading numbers (e.g., "1. ", "2. ")
      text = text.replace(/^\d+\.\s*/, '');

      if (text) {
        steps.push(text);
      }
    });
  }

  return createDirections(steps);
}
