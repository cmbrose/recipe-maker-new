import { assertBodySize } from '@/lib/security/body-limit';

export class InvalidJsonBodyError extends Error {}

export async function readJsonBody(request: Request): Promise<unknown> {
  await assertBodySize(request.clone());
  const text = await request.text();
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) throw new InvalidJsonBodyError('Request body must be valid JSON');
    throw error;
  }
}
