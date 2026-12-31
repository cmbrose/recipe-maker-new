# Backup and migration operations

Production uses Cosmos DB for NoSQL in database
`recipe-maker-cutover-live20261231`. The former Mongo database is stale and
must not be treated as a current rollback target. Its backup job and private
`cosmos-production-backups` container remain in operation. Legacy Mongo and
SQL backup/restore tooling is preserved in Git history at commit `50069e2`;
do not delete those accounts or their backups.

The new `recipe-maker-nosql-prod` account is serverless, uses Entra-only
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
delivery has not been tested. The job targets the live NoSQL database. The
Mongo backup remains active independently; its source is no longer live.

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

## Historical Mongo-to-NoSQL cutover procedure

The following describes the completed cutover and is not an ongoing sync.
Any future migration requires a separately approved plan and fresh data.

1. Prepare a new empty database named `recipe-maker-cutover-<unique lowercase
   alphanumeric suffix of 6-32 characters>` with three `/id` containers.
   Grant the operator, application and backup identities only the required
   database-scoped data roles. Review that no other process can write to it.
2. Obtain approval for a write freeze, stop and drain **all** Mongo writers
   (including signed-in view counts and external integrations), then run and
   verify a fresh Mongo backup. The Mongo export is not atomic; it is only a
   consistent cutover source while writes are stopped.
3. Use `BACKUP_PREFIX=<fresh-prefix> NOSQL_TARGET_DATABASE=<new-database> node
   scripts/import-nosql-backup.js --apply`. The importer checks checksums and
   the two approved duplicate menu exclusions, verifies each inserted document,
   and stops on unsupported BSON. A partial import can be resumed only if every
   existing document exactly matches the new source; unexpected or changed
   documents cause it to stop. It never updates or cleans up an existing copy.
4. Independently compare every source document, IDs, field types and references
   with the new database. Reconfigure the NoSQL backup job to the new database,
   run and verify a fresh backup and restore plan. Keep Mongo and its backup
   job intact.
5. Provision a dedicated `DATABASE_HEALTH_PROBE_TOKEN` GitHub Actions secret
   with at least 32 bytes of entropy in base64url form. Set
   `PRODUCTION_NOSQL_DATABASE` to the verified cutover database and only then
   set `PRODUCTION_DATA_BACKEND=nosql` and `PRODUCTION_WRITE_FREEZE=true`.
   The deployed app then returns 503 for all routes except health and protected
   readiness, including signed-in views and MCP writes. Review the deployment
   and obtain separate owner approval before switching or merging. The workflow
   fails closed while the selector is still `mongo`.
6. Verify authenticated `/api/ready`, recipes, menus, OAuth and allowlist,
   write paths, and backup monitoring. An anonymous `/api/health` or
   `/api/live` only checks process liveness, not database readiness. Once the
   frozen deployment is verified, set `PRODUCTION_WRITE_FREEZE=false` and
   update the app's `WRITE_FREEZE=false` environment setting to reopen service.
   Confirm the new revision and readiness before allowing further deployments.

Once NoSQL accepts writes, Mongo becomes stale. Rolling back without a tested
NoSQL-to-Mongo reconciliation can lose writes; freeze writes and preserve a
verified NoSQL backup before planning rollback. There is currently no tested
automatic reverse migration.
