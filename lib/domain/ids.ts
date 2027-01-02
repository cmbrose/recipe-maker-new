import { DocumentIdSchema } from '@/types/recipe';
import { InvalidDocumentIdError } from './errors';

export function normalizeDocumentId(id: string): string {
  const parsed = DocumentIdSchema.safeParse(id);
  if (!parsed.success) throw new InvalidDocumentIdError(id);
  return id.toLowerCase();
}
