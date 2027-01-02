import { config } from 'dotenv';
import { resolve } from 'node:path';
import { backfillTags } from '../lib/services/tag-service';

config({ path: resolve(process.cwd(), '.env') });

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--apply') {
    throw new Error('Explicit --apply required; freeze recipe writes before backfilling');
  }
  await backfillTags();
  console.log('Tag catalog backfill complete.');
}

main().catch(error => {
  console.error('Tag catalog backfill failed:', error);
  process.exitCode = 1;
});
