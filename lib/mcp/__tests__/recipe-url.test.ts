import { recipeBrowserUrlBuilder } from '../recipe-url';

afterEach(() => {
  delete process.env.MCP_AUTH_ISSUER;
  delete process.env.MCP_RESOURCE_URL;
});

it.each([
  ['https://brose-recipes.com/api/mcp', 'https://brose-recipes.com/recipes/recipe123'],
  ['https://staging.example.com/api/mcp', 'https://staging.example.com/recipes/recipe123'],
  ['http://localhost:3000/api/mcp', 'http://localhost:3000/recipes/recipe123'],
])('uses the configured resource origin for %s', (resource, expected) => {
  process.env.MCP_AUTH_ISSUER = 'https://issuer.example.com/';
  process.env.MCP_RESOURCE_URL = resource;
  expect(recipeBrowserUrlBuilder()('recipe123')).toBe(expected);
});

it('rejects invalid resource configuration', () => {
  process.env.MCP_AUTH_ISSUER = 'https://issuer.example.com/';
  process.env.MCP_RESOURCE_URL = 'https://staging.example.com/other';
  expect(() => recipeBrowserUrlBuilder()).toThrow('Invalid MCP issuer or resource URL configuration');
});
