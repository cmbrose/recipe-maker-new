# Cosmos DB backups

The production backup container is `cosmos-production-backups` in the
`recipemakerbackupcentral` storage account. Public blob access and shared-key
access are disabled. The account uses locally redundant storage, blob versioning,
and 90-day blob and container soft delete. An authenticated public network
endpoint is enabled; this is not a private endpoint. Soft delete and versioning
do not protect against deletion of the storage account itself. The
`protect-cosmos-backup-account` CanNotDelete resource lock guards against
accidental account deletion, including deletion through its resource group.
It can be removed by authorized administrators and does not prevent blob
data-plane deletion or modification; it is not immutable or an independent
vault.

The initial `initial-20261231/` backup contains canonical Extended JSON exports
of `Recipe`, `Menu`, and `AllowedUser`, a checksum/count manifest, and index
metadata. It was compared with the live collections after downloading the blobs.
It reflects the database at the time of export, including any effects of the
known compromise; it is not evidence that the data was clean.

## Scheduled backup image

`Dockerfile.backup` builds `scripts/backup-cosmos.js`. The job requires an
Azure Container Apps managed identity and these non-secret environment values:

- `COSMOS_ACCOUNT_RESOURCE_ID`: resource ID of the Cosmos account.
- `BACKUP_STORAGE_ACCOUNT`: the storage account name.
- `BACKUP_STORAGE_CONTAINER`: the private container name.
- `AZURE_CLIENT_ID`: the backup identity's client ID, when using a
  user-assigned managed identity.

The identity needs permission to retrieve only the Cosmos account's read-only
keys and to read and write blobs in the backup container. It does not need
permission to delete blobs. A job that can write blobs can also overwrite them;
the script uses a new timestamped prefix and conditional creation, and the app
identity must not have backup-container write access. Never put credentials in
job environment variables, logs, images, or this repository.

The deployed job uses the `recipe-maker-backup` user-assigned identity. Its
custom Cosmos role grants only `readonlykeys/read` and `readonlykeys/action`
at the Cosmos account; its custom Blob role grants blob read and write, but not
delete, at the backup container. It also has `AcrPull` on the existing registry.
The Cosmos read-only keys are account-wide, so restrict who can alter this
identity or the job. The storage account and its role assignments are separate
from the application.

Each run exports canonical EJSON with BSON types, uploads each blob without
overwriting an existing one, downloads and compares it, and compares all
collections against fresh source reads. It writes the manifest last. Treat a
prefix without a verified manifest as incomplete. Any failure exits nonzero.
The comparison detects changed content but is not a point-in-time snapshot
across collections; a consistent cutover requires an approved write freeze or
another verified snapshot mechanism.

The `recipe-maker-backup` Container Apps job runs daily at 09:00 UTC. Azure
Monitor alerts subscription Owners on job failures and on the absence of a
verified backup log for 26 hours. The job was manually run and verified after
creation and again after the account deletion lock was added. Check alert
delivery and perform periodic restore drills; creating an
alert does not prove that the recipients received it.

Backups are not automatically deleted by this image. Retain dated backups for
at least 90 days; account for additional soft-deleted blobs and versions when
estimating storage costs.

## Restore drill

1. Select a dated prefix with a manifest. Download its blobs using an Entra
   identity authorized for the private container. Validate each checksum and
   count from the manifest, and preserve the original blobs.
2. Obtain approval for an isolated, empty MongoDB-compatible restore target.
   Never restore into or drop production collections for a drill. Use
   `mongoimport --jsonArray` to import each EJSON file into its matching
   collection; supply credentials through a protected MongoDB tools config file
   rather than command-line arguments. Check the tool and target compatibility
   first. Keep the config file and downloaded data private and remove the
   temporary copies after the drill.
3. Compare every restored document, BSON type and ID, collection counts,
   indexes, and menu-to-recipe references with the backup. Record success or
   failure without logging documents or credentials. Test restoration
   periodically and after backup-tool changes.

## SQL backup and restore

The SQL logical backup covers the current production application's SQL data.
It is separate from, and does not replace, the running Cosmos backup. The
private `sql-production-backups` container shares the
storage account protections described above. Backups are retained indefinitely
unless explicitly cleaned up; they are not immutable.

The `recipe-maker-sql-backup` Container Apps job runs daily at 09:15 UTC using
the dedicated `recipe-maker-sql-backup` managed identity. The identity has SQL
CONNECT and SELECT on `app`, scoped blob read and write (not delete), and
`AcrPull`. Azure Monitor alerts subscription Owners on job failures and on the
absence of a verified-success log for 26 hours. The missed-run query has
observed a successful run, but notification delivery has not been tested.
Check delivery and periodically repeat an approved restore drill.

The first manually verified SQL backup, `2026-12-31T14-56-22-774Z`, contains
410 recipes, two menus and five allowlisted users. It was restored into a new,
empty free-tier database; every restored document was compared with staging and
application reads were exercised. The approved temporary database was then
deleted. This verifies recovery of the static SQL staging data, not the
cleanliness of the historical data. A post-cutover SQL backup also succeeded
and was compared against live SQL; repeat restore drills for live backups.

`Dockerfile.backup-sql` runs `scripts/backup-sql.js`. Its dedicated managed
identity needs SQL CONNECT and SELECT on the `app` schema, plus scoped read
and write (not delete) access to a private backup container. The application
identity must not be able to write or delete backups. Set the non-secret
`SQL_SERVER`, `SQL_DATABASE`, `BACKUP_STORAGE_ACCOUNT`,
`BACKUP_STORAGE_CONTAINER`, and, for a user-assigned identity,
`AZURE_CLIENT_ID`. Use a separate identity from the app and Cosmos backup.

The job reads the three application tables in a single SQL SNAPSHOT-isolation
transaction, preserves the exact EJSON document and ID for each row, and
verifies each uploaded blob by reading it back. It records counts, checksums
and the snapshot start/end window in a manifest written last. Incomplete
prefixes or jobs without a verified success log are not successful backups.
This export covers the application tables, not snapshot staging tables, SQL
security configuration, arbitrary future schema objects, or the two legacy
duplicate menus excluded from SQL staging (which remain in Cosmos backups).
Review and update the format and restore procedure when the schema changes.
The export can preserve dangling references; it does not assert that
application data is clean or free from effects of the earlier compromise.

To perform an approved restore drill, use a **new, empty** SQL database named
`recipe-maker-restore-<unique-lowercase-alphanumeric-suffix>` and an Entra
identity with database CONTROL plus read access to the private backup
container. Native restore into the free tier is unsupported, so create a new
empty free-tier database where eligible, then import:

```bash
BACKUP_STORAGE_ACCOUNT='<account>' BACKUP_STORAGE_CONTAINER='<container>' \
BACKUP_PREFIX='<completed-sql-backup-prefix>' \
SQL_RESTORE_SERVER='<server>.database.windows.net' \
SQL_RESTORE_DATABASE='recipe-maker-restore-<unique-suffix>' \
node scripts/restore-sql-backup.js --apply
```

The script refuses other database names and checks the actual target is empty
and inspectable. It verifies checksums, BSON IDs, every restored document, and
reports missing menu references without dropping or overwriting data. Compare
the report with the source and test application behavior before treating the
drill as successful. The database and blobs are not deleted automatically.
Keep the backup files and any recovery evidence until their owner authorizes
retirement.

At the measured snapshot size of approximately 0.95 MB, 90 daily copies
would occupy approximately 85 MB before growth, versions, soft-deleted blobs
and request overhead. Container job, monitoring, storage, and SQL wake-up
charges are separate. At the observed 60-minute SQL auto-pause setting and
0.5-vCore minimum, 30 daily wakeups could consume roughly 54,000 vCore-seconds
per month before other traffic; actual billing and pause timing must be
measured. Microsoft documentation currently describes a 15-minute free-tier
delay, so verify the live behavior rather than assuming either figure.
