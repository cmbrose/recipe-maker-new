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
`Menu`, `AllowedUser`, and `Tag`, writes sorted canonical JSON and checksums,
reads each blob back, compares the source again, and writes `manifest.json`
last.
Only treat prefixes with a verified manifest and matching collection files as
complete backups. It is **not an atomic multi-container snapshot**.

Confirm the backup job's schedule, target database, most recent successful
execution, alerts, and notification delivery in Azure. Check Cosmos
continuous backup, storage retention and access policies; a CanNotDelete lock
does not protect individual documents from deletion. Keep backups
independently protected from application deletion or compromise, and test
recovery.

### Start a backup on demand

After confirming the Azure CLI subscription, job, target database, storage
container, and managed identity, start an execution of the configured Container
Apps job:

```bash
az containerapp job start --name '<backup-job-name>' --resource-group '<resource-group>'
```

Monitor the execution and its logs in Azure. Confirm it completed successfully,
then verify the timestamped backup's manifest, collection checksums and counts
before relying on it. If the source changes during the backup, the job fails
and does not write the manifest; retry when writes are quiet. For a consistent
recovery point across containers, coordinate an approved maintenance window:
the source comparison is not an atomic snapshot.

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
   alphanumeric characters. Provision `Recipe`, `Menu`, `AllowedUser`, and
   `Tag` containers with `/id` partition keys and grant the CLI identity
   scoped NoSQL write and Blob read permissions. Verify the target is not live.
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
