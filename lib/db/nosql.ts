import { randomBytes } from 'node:crypto';
import { AzureCliCredential, ManagedIdentityCredential } from '@azure/identity';
import { CosmosClient, type Container, type SqlQuerySpec } from '@azure/cosmos';
import type { Recipe } from '@/types/recipe';
import type { Menu } from '@/types/menu';
import type { AllowedUser } from '@/types/user';
import type { TagCatalogMarker, TagDocument } from '@/types/tag';

export const documentCollections = {
  recipe: 'Recipe',
  menu: 'Menu',
  allowedUser: 'AllowedUser',
  tag: 'Tag',
} as const;
export type Collection = (typeof documentCollections)[keyof typeof documentCollections];
export type StoredDocument = { id: string; createdAt: Date; updatedAt?: Date; lastViewed?: Date | null };
type CollectionFor<T extends StoredDocument> =
  T extends Recipe ? 'Recipe' :
  T extends Menu ? 'Menu' :
  T extends AllowedUser ? 'AllowedUser' :
  T extends TagDocument | TagCatalogMarker ? 'Tag' : never;
type WireDocument = Omit<StoredDocument, 'createdAt' | 'updatedAt' | 'lastViewed'> & {
  createdAt: string; updatedAt?: string; lastViewed?: string | null;
  [key: string]: unknown;
};

let client: CosmosClient | undefined;

function container(name: Collection): Container {
  const endpoint = process.env.COSMOS_NOSQL_ENDPOINT;
  const database = process.env.COSMOS_NOSQL_DATABASE;
  if (!endpoint || !database) throw new Error('COSMOS_NOSQL_ENDPOINT and COSMOS_NOSQL_DATABASE are required');
  const parsed = new URL(endpoint);
  if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.documents.azure.com') ||
      parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('Invalid Cosmos NoSQL endpoint');
  }
  const mode = process.env.COSMOS_IDENTITY_MODE || 'managed';
  if (mode !== 'managed' && mode !== 'developer') throw new Error('Invalid COSMOS_IDENTITY_MODE');
  client ??= new CosmosClient({
    endpoint,
    aadCredentials: mode === 'managed' ? new ManagedIdentityCredential() : new AzureCliCredential(),
  });
  return client.database(database).container(name);
}

function decode<T extends StoredDocument>(value: WireDocument): T {
  const date = (v: string): Date => {
    const result = new Date(v);
    if (Number.isNaN(result.valueOf())) throw new Error('Invalid stored date');
    return result;
  };
  const { _rid, _self, _etag, _attachments, _ts, ...document } = value;
  void _rid; void _self; void _etag; void _attachments; void _ts;
  return {
    ...document,
    createdAt: date(value.createdAt),
    ...(value.updatedAt === undefined ? {} : { updatedAt: date(value.updatedAt) }),
    ...(value.lastViewed == null ? {} : { lastViewed: date(value.lastViewed) }),
  } as T;
}

function encode<T extends StoredDocument>(value: T): WireDocument {
  return JSON.parse(JSON.stringify(value)) as WireDocument;
}

export function newId(): string {
  return randomBytes(12).toString('hex');
}

export function normalizeId(id: string): string {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new Error('Invalid document ID');
  return id.toLowerCase();
}

export async function listDocuments<T extends StoredDocument>(name: CollectionFor<T>, query: SqlQuerySpec = { query: 'SELECT * FROM c' }): Promise<T[]> {
  const { resources } = await container(name).items.query<WireDocument>(query).fetchAll();
  return resources.map(decode<T>);
}

export async function getDocument<T extends StoredDocument>(name: CollectionFor<T>, id: string): Promise<T | null> {
  id = normalizeId(id);
  try {
    const { resource } = await container(name).item(id, id).read<WireDocument>();
    return resource ? decode<T>(resource) : null;
  } catch (error) {
    if ((error as { code?: number }).code === 404) return null;
    throw error;
  }
}

export async function createDocument<T extends StoredDocument>(name: CollectionFor<T>, value: T): Promise<void> {
  if (normalizeId(value.id) !== value.id) throw new Error('Document ID must be lowercase');
  await container(name).items.create(encode(value));
}

export async function deleteDocument(name: Collection, id: string): Promise<void> {
  id = normalizeId(id);
  try {
    await container(name).item(id, id).delete();
  } catch (error) {
    if ((error as { code?: number }).code !== 404) throw error;
  }
}

export async function mutateDocument<T extends StoredDocument>(
  name: CollectionFor<T>, id: string, mutate: (doc: T) => T | Promise<T>,
): Promise<T | null> {
  id = normalizeId(id);
  const item = container(name).item(id, id);
  for (let attempt = 0; attempt < 5; attempt++) {
    let resource: WireDocument | undefined;
    let etag: unknown;
    try {
      const result = await item.read<WireDocument>();
      resource = result.resource;
      etag = result.headers.etag;
    } catch (error) {
      if ((error as { code?: number }).code === 404) return null;
      throw error;
    }
    if (!resource) return null;
    if (typeof etag !== 'string' || !etag) throw new Error('Cosmos read did not return an ETag');
    const next = await mutate(decode<T>(resource));
    if (next.id !== id) throw new Error('Document ID cannot change');
    try {
      await item.replace(encode(next), { accessCondition: { type: 'IfMatch', condition: etag } });
      return next;
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code === 404) return null;
      if (code !== 412 || attempt === 4) throw error;
    }
  }
  throw new Error('Concurrent modification retries exhausted');
}

export async function checkNoSqlHealth(): Promise<void> {
  await container('Recipe').items.query({ query: 'SELECT TOP 1 VALUE c.id FROM c' }, { maxItemCount: 1 }).fetchNext();
}
