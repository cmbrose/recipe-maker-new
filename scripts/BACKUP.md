# Backup and restore operations

This runbook describes the scripts in this checkout, not a guarantee of
current Azure resource state. Confirm configuration, permissions, alerts,
and backup freshness in Azure before relying on them. Never use a restore
drill to write to the live database.

## Independent NoSQL backup

The `Dockerfile.backup-nosql` image runs `backup-nosql.js` using a managed
identity (`AZURE_CLIENT_ID` selects a user-assigned identity if set). It
requires `COSMOS_NOSQL_ENDPOINT`, `COSMOS_NOSQL_DATABASE`,
`BACKUP_STORAGE_ACCOUNT`, and `BACKUP_STORAGE_CONTAINER`. The identity needs
NoSQL read access and Blob read/write access. The script exports `Recipe`,
`Menu`, and `AllowedUser`, writes sorted canonical JSON and checksums, reads
each blob back, compares the source again, and writes `manifest.json` last.
Only treat prefixes with a verified manifest and matching collection files as
complete backups. It is **not an atomic multi-container snapshot**.

The last recorded deployment had a daily backup job with failure and
missed-run alerts; alert delivery had not been tested. Confirm the schedule,
target database, most recent successful backup, and notification delivery
rather than assuming this historical configuration is still current. Keep
backups independently protected from app deletion or compromise, and test
recovery.

At cutover the production NoSQL account was serverless with continuous
seven-day backup and a CanNotDelete lock, which does not protect documents
against deletion. The backup identity had database-scoped read and Blob
read/write (not delete). The backup storage account had versioning and 90-day
blob and container soft delete, but no immutability or expiration; its
authenticated endpoint was public, not private. Recheck these settings and
the current retention and access policies in Azure.

## Restore drill

`restore-nosql-backup.js` reads the Blob container and NoSQL account hardcoded
in the script. It uses the logged-in Azure CLI identity for Blob reads and
NoSQL access. The script requires `--apply` and a
timestamp `BACKUP_PREFIX` in `YYYY-MM-DDTHH-mm-ss-SSSZ` format; there is no
dry-run mode. It validates the manifest, checksums and counts, then compares
all target containers before inserting missing documents and verifying them.
It refuses to overwrite different or unexpected documents. A partial restore
can be resumed only if existing target records match the selected backup.

Before running:

1. Select and independently verify the desired completed backup and confirm
   the active Azure CLI subscription and identity.
2. Provision a separate empty database in the script's NoSQL account, named
   `recipe-maker-restore-<suffix>` where the suffix is 6–32 lowercase
   alphanumeric characters. Provision `Recipe`, `Menu`, and `AllowedUser`
   containers with `/id` partition keys and grant the CLI identity scoped
   NoSQL write and Blob read permissions. Verify the target is not live.
3. Explicitly set the target. Without `NOSQL_RESTORE_DATABASE` the script
   uses its hardcoded default drill database, which may already contain data.
   Inspect the script and target before running.

```bash
BACKUP_PREFIX='<verified-backup-prefix>' \
NOSQL_RESTORE_DATABASE='recipe-maker-restore-<unique-suffix>' \
node scripts/restore-nosql-backup.js --apply
```

Replace the placeholder suffix and prefix before use. Afterward verify the
reported counts and inspect the target; a failed run may have inserted some
documents. Keep or remove drill resources only with owner approval. The script
does not switch the application to a restored database; recovery into service
requires a separate, approved cutover plan and validation.

## Historical cutover record

At cutover, a frozen backup was restored and compared in a separate drill
database (410 recipes, two menus, five allowlisted users); a post-reopen
backup was independently checked by checksum and count. The restore
databases were retained. These counts are historical, not instructions to
reuse a target.

The prior Azure SQL server, Mongo accounts and backup jobs were recorded as
deleted after validation. Historical Mongo EJSON backups and SQL JSON exports
were retained; Mongo backups retain two excluded legacy menus. Migration and
recovery tooling is in Git history at `50069e2` (Mongo importer at `d1acdb5`).
Backups may contain data affected by the historical compromise.
