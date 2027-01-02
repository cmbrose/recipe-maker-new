import { recipeBrowserUrlBuilder } from '../recipe-url';

const recipeId = 'c'.repeat(24);

afterEach(() => {
  delete process.env.MCP_AUTH_ISSUER;
  delete process.env.MCP_RESOURCE_URL;
});

it.each([
  'https://brose-recipes.com/api/mcp',
  'https://staging.example.com/api/mcp',
  'http://localhost:3000/api/mcp',
])('uses the configured resource origin for %s', (resource) => {
  process.env.MCP_AUTH_ISSUER = 'https://issuer.example.com/';
  process.env.MCP_RESOURCE_URL = resource;
  const expectedOrigin = new URL(resource).origin;
  expect(recipeBrowserUrlBuilder()(recipeId)).toBe(`${expectedOrigin}/recipes/${recipeId}`);
});

it('rejects invalid resource configuration', () => {
  process.env.MCP_AUTH_ISSUER = 'https://issuer.example.com/';
  process.env.MCP_RESOURCE_URL = 'https://staging.example.com/other';
  expect(() => recipeBrowserUrlBuilder()).toThrow('Invalid MCP issuer or resource URL configuration');
});
