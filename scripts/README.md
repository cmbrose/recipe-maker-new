# Scripts

Production deploys from `.github/workflows/deploy-container-app.yml` on merge to `main`.

| Script | Purpose |
| --- | --- |
| `backup-nosql.js` | Daily production backup job (`Dockerfile.backup-nosql`) |
| `restore-nosql-backup.js` | Restore a backup into a drill database |
| `manage-allowlist.ts` | `pnpm user:add`, `user:remove`, `user:list` |
| `seed-db.ts` | `pnpm db:seed`, development accounts only |
| `setup-app-insights.sh` | Provision Application Insights |

See [BACKUP.md](BACKUP.md) for backup and restore operations.
