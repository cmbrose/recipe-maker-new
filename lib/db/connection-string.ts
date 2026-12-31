export function requireMongoConnectionString(value: string | undefined): string {
  if (!value) {
    throw new Error('COSMOS_DB_CONNECTION_STRING is not set');
  }
  if (!value.startsWith('mongodb://')) {
    throw new Error('COSMOS_DB_CONNECTION_STRING must use the mongodb:// scheme; mongodb+srv:// is not supported');
  }
  return value;
}
