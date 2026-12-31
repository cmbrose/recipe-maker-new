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

Azure SQL does not accept a native MongoDB restore; a future SQL migration needs
its own conversion, content comparison, backups, and restore procedure.
