import { createHash } from 'node:crypto';
import { createDocument, deleteDocument, listDocuments } from '@/lib/db/nosql';

interface AllowedUser { id: string; email: string; createdAt: Date }

async function findUsers(email: string): Promise<AllowedUser[]> {
  return listDocuments<AllowedUser>('AllowedUser', {
    query: 'SELECT * FROM c WHERE c.email = @email',
    parameters: [{ name: '@email', value: email.toLowerCase() }],
  });
}
export async function isEmailAllowed(email: string): Promise<boolean> {
  try { return (await findUsers(email)).length > 0; }
  catch { console.error('Error checking allowlist'); return false; }
}
export async function addAllowedEmail(email: string): Promise<void> {
  const normalized = email.toLowerCase();
  if ((await findUsers(normalized)).length) return;
  const id = createHash('sha256').update(normalized).digest('hex').slice(0, 24);
  try { await createDocument('AllowedUser', { id, email: normalized, createdAt: new Date() }); }
  catch (error) {
    if ((error as { code?: number }).code !== 409) throw error;
    if (!(await findUsers(normalized)).length) throw error;
  }
}
export async function removeAllowedEmail(email: string): Promise<void> {
  for (const user of await findUsers(email)) await deleteDocument('AllowedUser', user.id);
}
export async function getAllowedEmails(): Promise<string[]> {
  return (await listDocuments<AllowedUser>('AllowedUser')).map(user => user.email);
}
