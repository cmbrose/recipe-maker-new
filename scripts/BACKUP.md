# Backup operations

Production uses Cosmos DB for NoSQL in database
`recipe-maker-cutover-live20261231`.

## Retired SQL and Mongo data

The Azure SQL server, both Mongo accounts and their backup jobs were deleted on
2026-12-31, after a fresh Mongo backup matched every live NoSQL record. Their
final backups remain in the private storage account:

- `cosmos-production-backups`: canonical EJSON. The last production backup is
  `2027-01-01T00-54-57-618Z`; `dev-account-archive` holds the development data.
- `sql-production-backups`: JSON exports from the SQL period.

Migration and recovery tooling for both is in Git history at commit `50069e2`
(the Mongo importer at `d1acdb5`).

## NoSQL backups

The `recipe-maker-nosql-prod` account is serverless, uses Entra-only
authentication, TLS 1.2, continuous seven-day backup and a reversible
CanNotDelete lock. The lock does not prevent document deletion. The application
identity has data contributor on `/dbs/recipe-maker-cutover-live20261231`; the
existing dedicated backup identity has data reader there and blob read/write (not
delete) on `nosql-production-backups`. The storage account has versioning and
90-day blob and container soft delete, but no immutability or expiration.
The authenticated storage endpoint is public, not a private endpoint.
The production app's managed identity was verified against all three live
containers.

The separate `recipe-maker-nosql-backup` job runs daily at 09:30 UTC and has
failure and missed-run alerts. It writes canonical sorted JSON, checksums and
counts, reads blobs back, compares the source again, and writes the manifest
last. It is not an atomic multi-container snapshot. Alert notification
delivery has not been tested. The job targets the live NoSQL database.

The frozen cutover backup `2026-12-31T21-38-37-558Z` was restored into the
separate `recipe-maker-restore-prod20261231` database and every document was
read back and compared: 410 recipes, two menus and five allowlisted users.
The post-reopen backup `2026-12-31T21-51-12-654Z` was independently downloaded
and verified by checksum and count. The restore databases remain in place; do
not delete them without approval. Mongo backups retain the two excluded legacy
menus. Backups may contain data affected by the historical compromise.

`scripts/restore-nosql-backup.js` defaults to that fixed drill database and
refuses any target whose existing documents differ from the selected backup.
It also accepts a separately provisioned
`recipe-maker-restore-<unique lowercase alphanumeric suffix of 6-32 characters>`
database via `NOSQL_RESTORE_DATABASE`, including for future cutover backups.
It requires a CLI identity with scoped NoSQL write and Blob read permissions.
It never overwrites existing records; a partial restore can be resumed only
when the existing records match exactly. The existing drill is already populated,
so restoring a different backup requires a new target:

```bash
BACKUP_PREFIX='<verified-nosql-backup-prefix>' node scripts/restore-nosql-backup.js --apply
```
