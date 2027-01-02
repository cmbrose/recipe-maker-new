# Scripts

## Tag catalog initialization and recovery

The catalog is initialized separately for each database. For a new database,
or after a restore or an old-version rollback, provision a `Tag` Cosmos NoSQL
container with `/id` as its partition key and grant the app and backup
identities appropriate access. Freeze recipe writes, deploy catalog-aware code
to every application instance, and run
`pnpm exec tsx scripts/backfill-tags.ts --apply` against that database. Confirm
success before unfreezing writes. Backfill is idempotent and can be retried
after failure; an uninitialized catalog reports an error instead of returning
incomplete suggestions.

Do not let older app instances or direct imports write recipes after the
backfill. Freeze writes and repeat the backfill after an old-version rollback,
direct import, or restore. Repeating it adds missing tags but never removes
existing ones. Tags match exactly and are case-sensitive; deleting one removes
that exact tag from matching recipes and then the catalog. Deletion is
best-effort: a failure can leave some recipes changed, and retrying the same
deletion continues removal. A simultaneous recipe write may re-add a tag or
leave a recipe and catalog out of sync. Avoid concurrent recipe edits during
deletion and rerun backfill under a write freeze to repair missing catalog
entries. An unsuccessful recipe save may leave an unused catalog tag. Users
manage tags at `/tags`; the API contract is in
[API_DOCUMENTATION.md](../API_DOCUMENTATION.md#tag-catalog-get-recipes-tags-delete-recipes-tags).

The backup job is deployed separately from the application workflow and must
run the `Dockerfile.backup-nosql` image with the `Tag`-aware
`scripts/backup-nosql.js`. Older backups do not contain the catalog and cannot
restore unused tags. `restore-nosql-backup.js` restores `Tag` when it is
present; provision the container first. If it is absent, backfill can restore
only tags currently present in recipes.

Production deploys from `.github/workflows/deploy-container-app.yml` on merge to `main`.

| Script | Purpose |
| --- | --- |
| `backfill-tags.ts` | Initialize or repair catalog from recipe tags; requires explicit `--apply` |
| `backup-nosql.js` | Daily production backup job (`Dockerfile.backup-nosql`) |
| `restore-nosql-backup.js` | Restore a backup into a drill database |
| `manage-allowlist.ts` | `pnpm user:add`, `user:remove`, `user:list` |
| `seed-db.ts` | `pnpm db:seed`, development accounts only |

The allowlist and seed commands load `.env` and use the selected Cosmos
account and database. Verify the target before running them. Seed requires
`ALLOW_DEV_SEED=true`, developer identity mode and a non-production account.
See [BACKUP.md](BACKUP.md) for backup and restore operations and
[production deployment](../PRODUCTION_DEPLOYMENT.md) for the supported
Container Apps monitoring workflow.
