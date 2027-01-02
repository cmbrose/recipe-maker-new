import { z } from 'zod';
import { getTagNames } from '@/lib/services/tag-service';
import type { MCPTool } from '../types';

const listTagsSchema = z.object({});

export const listTagsTool: MCPTool<typeof listTagsSchema> = {
  name: 'list_tags',
  description: 'List the sorted tag catalog, including tags not currently used on any recipe.',
  annotations: { readOnlyHint: true, openWorldHint: false },
  inputSchema: listTagsSchema,
  handler: async () => {
    const tags = await getTagNames();
    return { content: [{ type: 'text', text: JSON.stringify({ tags }, null, 2) }] };
  },
};
