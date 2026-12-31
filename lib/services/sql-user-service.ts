import { ObjectId } from 'mongodb';
import { deleteSqlDocument, insertSqlDocumentIfMissing, listSqlDocuments } from '@/lib/db/sql-store';

export async function isEmailAllowed(email: string): Promise<boolean> {
  try {
    return (await listSqlDocuments('AllowedUser')).some(user => user.email === email.toLowerCase());
  } catch {
    console.error('Error checking SQL allowlist');
    return false;
  }
}

export async function addAllowedEmail(email: string): Promise<void> {
  const normalized = email.toLowerCase();
  await insertSqlDocumentIfMissing('AllowedUser', { _id: new ObjectId(), email: normalized, createdAt: new Date() },
    user => user.email === normalized);
}

export async function removeAllowedEmail(email: string): Promise<void> {
  const user = (await listSqlDocuments('AllowedUser')).find(user => user.email === email.toLowerCase());
  if (user) await deleteSqlDocument('AllowedUser', user._id.toHexString());
}

export async function getAllowedEmails(): Promise<string[]> {
  return (await listSqlDocuments('AllowedUser')).map(user => user.email);
}
