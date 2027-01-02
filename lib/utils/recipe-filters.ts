import type { RecipeFilters, RecipeSort } from '@/types/recipe';

export const recipeSortValues: RecipeSort[] = [
  'name-asc', 'name-desc', 'created-asc', 'created-desc', 'viewed-asc', 'viewed-desc',
];

export function normalizeRecipeFilters(filters: RecipeFilters = {}): RecipeFilters {
  const normalized: RecipeFilters = {};
  if (filters.search?.trim()) normalized.search = filters.search.trim();
  if (filters.tags?.length) normalized.tags = Array.from(new Set(filters.tags.map(tag => tag.trim()).filter(Boolean))).sort();
  if (filters.sourceKind) normalized.sourceKind = filters.sourceKind;
  if (filters.sort) normalized.sort = filters.sort;
  if (filters.page != null) normalized.page = filters.page;
  if (filters.limit != null) normalized.limit = filters.limit;
  return normalized;
}

export function serializeRecipeFilters(filters: RecipeFilters = {}): URLSearchParams {
  const params = new URLSearchParams();
  const normalized = normalizeRecipeFilters(filters);
  if (normalized.search) params.set('search', normalized.search);
  if (normalized.tags) normalized.tags.forEach(tag => params.append(tag.includes(',') ? 'tag' : 'tags', tag));
  if (normalized.sourceKind) params.set('sourceKind', normalized.sourceKind);
  if (normalized.sort) params.set('sort', normalized.sort);
  if (normalized.page != null) params.set('page', String(normalized.page));
  if (normalized.limit != null) params.set('limit', String(normalized.limit));
  return params;
}

export function parseRecipeFilters(searchParams: URLSearchParams): RecipeFilters {
  const filters: RecipeFilters = {};
  const search = searchParams.get('search')?.trim();
  if (search) filters.search = search;

  const tags = [
    ...searchParams.getAll('tag'),
    ...searchParams.getAll('tags').flatMap(value => value.split(',')),
  ].map(tag => tag.trim()).filter(Boolean);
  if (tags.length) filters.tags = Array.from(new Set(tags));

  const sourceKind = searchParams.get('sourceKind');
  if (sourceKind) filters.sourceKind = sourceKind as RecipeFilters['sourceKind'];

  const sort = searchParams.get('sort');
  if (sort) filters.sort = sort as RecipeSort;

  const page = searchParams.get('page');
  if (page !== null && /^\d+$/.test(page) && Number(page) > 0) filters.page = Number(page);

  const limit = searchParams.get('limit');
  if (limit !== null && /^\d+$/.test(limit) && Number(limit) > 0) filters.limit = Math.min(Number(limit), 100);
  return normalizeRecipeFilters(filters);
}

export function parseRecipePageFilters(searchParams: URLSearchParams): RecipeFilters {
  const { search, tags, sourceKind, sort } = parseRecipeFilters(searchParams);
  return {
    ...(search ? { search } : {}),
    ...(tags?.length ? { tags } : {}),
    ...(sourceKind === 'url' || sourceKind === 'manual' ? { sourceKind } : {}),
    sort: sort && recipeSortValues.includes(sort) ? sort : 'viewed-desc',
  };
}
