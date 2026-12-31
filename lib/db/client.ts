// MongoDB client singleton for Next.js
// Prevents multiple instances in development (hot reload)

import { MongoClient, Db, Collection, ObjectId } from 'mongodb';
import type { Recipe as RecipeType } from '@/types/recipe';
import type { Menu as MenuType } from '@/types/menu';
import type { AllowedUser } from '@/types/user';

// MongoDB document types with _id as ObjectId
export interface RecipeDocument extends Omit<RecipeType, 'id'> {
  _id: ObjectId;
}

export interface MenuDocument extends Omit<MenuType, 'id'> {
  _id: ObjectId;
}

export interface AllowedUserDocument extends Omit<AllowedUser, 'id'> {
  _id: ObjectId;
}

// Cached on globalThis to survive hot reloads in development
const globalForMongo = globalThis as unknown as {
  clientPromise: Promise<MongoClient> | undefined;
};

// Connect on first use so that builds don't need a connection string
function getClient(): Promise<MongoClient> {
  if (!globalForMongo.clientPromise) {
    const uri = process.env.COSMOS_DB_CONNECTION_STRING;
    if (!uri) {
      throw new Error('COSMOS_DB_CONNECTION_STRING environment variable is not set');
    }
    globalForMongo.clientPromise = new MongoClient(uri).connect();
  }
  return globalForMongo.clientPromise;
}

export { ObjectId };

// Helper to get database
export async function getDatabase(): Promise<Db> {
  const client = await getClient();
  return client.db(process.env.COSMOS_DB_NAME || 'recipe-maker');
}

// Helper to get collections with types
export async function getRecipesCollection(): Promise<Collection<RecipeDocument>> {
  const db = await getDatabase();
  return db.collection<RecipeDocument>('Recipe');
}

export async function getMenusCollection(): Promise<Collection<MenuDocument>> {
  const db = await getDatabase();
  return db.collection<MenuDocument>('Menu');
}

export async function getAllowedUsersCollection(): Promise<Collection<AllowedUserDocument>> {
  const db = await getDatabase();
  return db.collection<AllowedUserDocument>('AllowedUser');
}
