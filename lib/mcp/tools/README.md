# MCP Tools

This directory contains the individual tool implementations for the Model Context Protocol (MCP) server.

Each tool is a self-contained module that exports an `MCPTool` object with:
- `name`: The tool's identifier
- `description`: Human-readable description
- `inputSchema`: Zod schema for validating arguments
- `handler`: Async function that executes the tool

## Available Tools

### `list-recipes.ts`
Lists recipes with filtering, sorting, and pagination.

### `get-recipe.ts`
Retrieves full details of a single recipe by ID.

### `create-recipe.ts`
Creates a new recipe.

### `update-recipe.ts`
Updates an existing recipe.

### `list-tags.ts`
Lists the persistent tag catalog, including unused tags.

### `delete-tag.ts`
Removes an exact, case-sensitive tag from matching recipes and the catalog.
This tool is marked destructive.

## Adding a New Tool

1. Create a new file in this directory (e.g., `my-tool.ts`)
2. Define the Zod input schema with descriptions
3. Implement the handler function
4. Export the tool object
5. Add it to the registry in `../tools.ts`
6. Update `/MCP_INTEGRATION.md` with documentation

Example:

```typescript
import { z } from 'zod';
import type { MCPTool } from '../types';

const myToolSchema = z.object({
  param: z.string().describe('Description of parameter'),
});

export const myTool: MCPTool<typeof myToolSchema> = {
  name: 'my_tool',
  description: 'What this tool does',
  inputSchema: myToolSchema,
  handler: async (args) => {
    // Implementation here
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ result: 'success' }, null, 2),
        },
      ],
    };
  },
};
```

## Authentication

Every MCP request requires an OAuth access token. The check is performed
before SDK dispatch in `/app/api/mcp/route.ts`; no individual tool can opt out.

## Return Format

All tools should return results in the MCP content format:

```typescript
return {
  content: [
    {
      type: 'text',
      text: JSON.stringify(data, null, 2),
    },
  ],
};
```

For expected domain errors, include `isError: true` and a stable `code`.
Unexpected service failures should be thrown so the MCP server handles them
as failures instead of returning a success-shaped fallback.

```typescript
return {
  content: [
    {
      type: 'text',
      text: JSON.stringify({
        error: 'Recipe not found',
        code: 'recipe_not_found',
        details: { id: '507f1f77bcf86cd799439011' },
      }, null, 2),
    },
  ],
  isError: true,
};
```
