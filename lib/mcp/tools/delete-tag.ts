import { removeTag } from '@/lib/services/tag-service';
import { DeleteTagInputSchema } from '@/types/tag';
import type { MCPTool } from '../types';

export const deleteTagTool: MCPTool<typeof DeleteTagInputSchema> = {
  name: 'delete_tag',
  description: 'Delete a tag from the catalog and remove it from all recipes that use it. Confirm this global deletion with the user first. Deletion is best-effort; a failed call may have already removed the tag from some recipes.',
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  inputSchema: DeleteTagInputSchema,
  handler: async ({ tag }) => {
    await removeTag(tag);
    return { content: [{ type: 'text', text: JSON.stringify({ success: true }, null, 2) }] };
  },
};
