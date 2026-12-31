export function isSqlBackend(): boolean {
  const backend = process.env.DATA_BACKEND;
  if (!backend || backend === 'mongo') return false;
  if (backend === 'sql') return true;
  throw new Error('DATA_BACKEND must be mongo or sql');
}
