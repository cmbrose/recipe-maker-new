import { z } from 'zod';

export const DeleteTagInputSchema = z.object({
  tag: z.string().min(1).describe('Exact, case-sensitive tag name'),
});

export interface TagDocument {
  id: string;
  name: string;
  createdAt: Date;
}

export interface TagCatalogMarker {
  id: string;
  kind: 'initialized';
  createdAt: Date;
}
