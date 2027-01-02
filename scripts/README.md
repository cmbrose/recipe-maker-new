# Scripts

## Tag catalog setup and recovery

Provision a `Tag` Cosmos NoSQL container with `/id` as its partition key and
grant the app and backup identities appropriate access. Freeze recipe writes,
deploy the catalog-aware code to every application instance, and run
`pnpm exec tsx scripts/backfill-tags.ts --apply` against that database.
Confirm success before unfreezing writes. Fresh databases also require this
initialization. The backfill is idempotent and can be retried after failure.
An uninitialized catalog reports an error instead of incomplete suggestions.

Do not let older app instances or direct imports write recipes after the
backfill. Freeze writes and repeat the backfill after an old-version rollback,
direct import, or restore. Repeating it adds missing tags but never removes
existing ones. Tags match exactly and are case-sensitive; deleting one removes
that exact tag from matching recipes and then the catalog. Deletion is
best-effort: a failure can leave some recipes changed, and retrying deletion
continues removal. A simultaneous recipe write may re-add a tag or leave a
recipe and catalog out of sync. Avoid concurrent recipe edits during deletion
and rerun backfill under a write freeze to repair missing catalog entries.
An unsuccessful recipe save may leave an unused catalog tag.

Update and deploy the separate backup job with the updated
`scripts/backup-nosql.js` before users rely on persistent unused tags. Backups
made before that update do not contain the catalog and cannot restore unused
tags. `restore-nosql-backup.js` restores `Tag` when present; provision the
container first. If absent, backfill restores tags currently in recipes only.

Production deploys from `.github/workflows/deploy-container-app.yml` on merge to `main`.

| Script | Purpose |
| --- | --- |
| `backup-nosql.js` | Daily production backup job (`Dockerfile.backup-nosql`) |
| `restore-nosql-backup.js` | Restore a backup into a drill database |
| `manage-allowlist.ts` | `pnpm user:add`, `user:remove`, `user:list` |
| `seed-db.ts` | `pnpm db:seed`, development accounts only |
| `setup-app-insights.sh` | Legacy Static Web App provisioning script; **do not use for Container Apps** |

The allowlist and seed commands load `.env` and use the selected Cosmos
account and database. Verify the target before running them. Seed requires
`ALLOW_DEV_SEED=true`, developer identity mode and a non-production account.
See [BACKUP.md](BACKUP.md) for backup and restore operations and
[production deployment](../PRODUCTION_DEPLOYMENT.md) for the Container Apps
monitoring workflow and safe provisioning alternative.
