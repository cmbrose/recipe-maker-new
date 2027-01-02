# Scripts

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
