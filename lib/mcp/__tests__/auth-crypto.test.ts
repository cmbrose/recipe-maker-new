import { spawnSync } from 'node:child_process';
import path from 'node:path';

it('verifies real signed JWTs against an issuer JWKS', () => {
  const fixture = path.join(__dirname, 'fixtures', 'auth-crypto.ts');
  const result = spawnSync(process.execPath, ['--import', 'tsx', fixture], { encoding: 'utf8' });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
});
