import { requireMongoConnectionString } from '../connection-string';

describe('requireMongoConnectionString', () => {
  it('accepts standard MongoDB connection strings without changing them', () => {
    const uri = 'mongodb://user:password@localhost:27017/recipe-maker?tls=true';
    expect(requireMongoConnectionString(uri)).toBe(uri);
  });

  it.each([undefined, ''])('rejects a missing connection string', (value) => {
    expect(() => requireMongoConnectionString(value)).toThrow('COSMOS_DB_CONNECTION_STRING is not set');
  });

  it.each(['mongodb+srv://user:password@example.com', 'https://example.com', 'mongodb:example.com'])(
    'rejects unsupported schemes without exposing the connection string',
    (value) => {
      expect(() => requireMongoConnectionString(value)).toThrow(
        'COSMOS_DB_CONNECTION_STRING must use the mongodb:// scheme'
      );
      try {
        requireMongoConnectionString(value);
      } catch (error) {
        expect((error as Error).message).not.toContain(value);
      }
    }
  );
});
