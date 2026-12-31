# Azure SQL migration staging

The app still uses Cosmos DB. No application cutover has been performed.
`recipe-maker` on `recipemaker-sql-central` is an isolated Azure SQL Database
using the free allowance with paid overages enabled. The logical server uses
Microsoft Entra-only authentication and TLS; the `migration-client` firewall
rule allows the current migration client. Review and remove or update that rule
when it is no longer needed. The database currently reports a 60-minute
auto-pause delay and a 0.5-vCore minimum. Open connections can prevent
auto-pause. Azure Monitor alerts subscription Owners when the free allowance
falls below 10,000 vCore-seconds; this is not a spending cap.

## Snapshot import

`import-sql-snapshot.js` reads a completed Cosmos backup from the private Blob
container using the signed-in Azure CLI identity, verifies its manifest and
checksums, and imports into an **empty** SQL database. It authenticates to SQL
with a short-lived Entra token; neither token is printed or stored. The target
server, database and storage account are deliberately fixed in the script.

```bash
BACKUP_PREFIX='<completed-backup-prefix>' node scripts/import-sql-snapshot.js
```

The importer stages each document as canonical Extended JSON in SQL, preserving
its BSON types and original ID. These snapshot tables are **not** an application
schema and cannot yet serve the site. The import is transactional and compares
every stored document with the verified backup before committing. It refuses to
overwrite a nonempty target.

The owner approved excluding two legacy string-ID duplicate menus from SQL,
while keeping them in Cosmos and the backups. The importer requires exactly two
such menus, verifies that each maps unambiguously through `Recipe.legacyId` to
an ObjectId menu with the same name and ordered recipe references, and checks
that the two retained menus have 44 directly resolving references. It stops if
these assumptions no longer hold. The original verified SQL snapshot contained
all four menus; `exclude-sql-legacy-menus.js --apply` was used once to remove
only the two approved duplicates from that staging snapshot after comparing all
SQL documents with the backup. It does not modify Cosmos or the backups.

## Before cutover

- Implement and test a SQL application schema and data-access layer, including
  authentication, recipe filtering and ordering, menus, allowlist management,
  health checks and maintenance scripts.
- Establish and restore-test independent SQL backups with at least 90 days'
  recoverability. Azure SQL free-tier point-in-time recovery is not a substitute.
- Reconcile against a fresh, verified Cosmos export. The current SQL snapshot is
  static and does not receive later writes.
- Obtain separate owner approval for a write freeze, deployment and cutover.
  Plan reconciliation of SQL writes if rolling back to Cosmos; do not delete the
  Cosmos account or evidence without separate approval.
