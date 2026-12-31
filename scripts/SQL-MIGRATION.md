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

## Connectivity decision

The current Container Apps environment uses the default Azure network, not a
customer-managed virtual network. The SQL server currently permits only the
migration client's IP address and the owner-approved "Allow Azure services"
rule. This rule permits network access from Azure services outside this
subscription; SQL authentication still applies. A read-only probe in the app
replica obtained a managed-identity token for SQL and opened a TCP connection
to SQL port 1433. An actual SQL login from the app remains unverified. The
separate SQL backup job has successfully connected and read the staging
tables. As of the staging review, Azure reported
321 possible app outbound IP addresses; these can change, and permitting each
individually would exceed SQL's 256 server-level firewall-rule limit.

The owner chose this option instead of moving the app and backup job to a new
VNet-integrated environment with a SQL private endpoint. Microsoft states an
existing environment's network type cannot be changed; a private endpoint
and related networking also incur charges. No private networking was provisioned.

The Container App now has a system-assigned identity. Its Entra database
principal has CONNECT and SELECT, INSERT, UPDATE and DELETE on the
`app` schema only; it has no database roles, no access to the snapshot tables,
and no permission to create tables or administer the database. Entra-only
authentication remains enabled. Application tables must be provisioned by a
separately authorized migration identity, not by the app.

References: [Container Apps networking](https://learn.microsoft.com/en-us/azure/container-apps/networking),
[SQL firewall rules](https://learn.microsoft.com/en-us/azure/azure-sql/database/firewall-configure?view=azuresql),
and [Private Link pricing](https://azure.microsoft.com/en-us/pricing/details/private-link/).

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

Use the read-only verifier to compare the current staging tables, document
contents, IDs and metadata with the original completed backup:

```bash
BACKUP_PREFIX='<original-completed-backup-prefix>' node scripts/verify-sql-snapshot.js
```

This checks the static staging snapshot, not subsequent Cosmos changes or SQL
application behavior.

## Application table staging

The `app.Recipe`, `app.Menu` and `app.AllowedUser` tables have been populated
from the original snapshot, with 410, two and five records respectively.
They retain the full original canonical EJSON document, including nested
values and BSON representations, alongside the 24-character ObjectId.
Each menu reference was checked against the staged recipe IDs. The app uses
MongoDB by default, and this copy is static; changes to Cosmos since the
backup are not included. The app identity can read and write these tables.

The guarded one-time preparation script checks the backup manifest and full
snapshot contents, validates IDs, expected document fields and references,
creates tables, copies records and compares every SQL document within one
transaction. It refuses to modify a nonempty `app` schema:

```bash
BACKUP_PREFIX='<original-completed-backup-prefix>' node scripts/prepare-sql-application.js --apply
```

Do not run it against an active application database. A final refresh needs a
separately reviewed procedure and an approved write freeze, not this script.

## SQL adapter rehearsal

The application has a feature-gated SQL adapter for recipes, menus and the
allowlist. It uses managed identity by default, limits idle pool connections,
preserves unmodified EJSON fields, and locks records during read-modify-write.
It is not enabled in the deployment. For isolated rehearsal with an authorized
developer identity, set `DATA_BACKEND=sql`, `SQL_SERVER`,
`SQL_DATABASE`, and `SQL_IDENTITY_MODE=developer`; the normal app identity
uses `SQL_IDENTITY_MODE=managed`. Do not point rehearsal writes at an active
database. The existing seed script refuses to run in SQL mode rather than
silently clear Cosmos data.

In SQL mode, anonymous `/api/live` and `/api/health` do not access the
database, allowing the serverless database to auto-pause. `/api/ready` checks
the SQL application table only after verifying a dedicated bearer token; it
fails closed if the token is missing or invalid. All three endpoints report
only status. The deployment workflow calls `/api/ready`, so SQL deployment
verification fails unless the database check succeeds. In Mongo mode all
three paths still ping MongoDB.

Before any SQL deployment, provision the same strong, randomly generated
base64url token (at least 32 bytes of entropy, 43-128 characters) as the
application secret-backed environment variable `SQL_HEALTH_PROBE_TOKEN` and
the GitHub Actions secret of the same name. Never use the application auth
secret, expose the token in logs, or send it to untrusted hosts. Protect and
rotate both copies together. The deployment workflow currently replaces the
application environment with Mongo settings; a separately reviewed cutover
must preserve the SQL settings and probe secret, then verify SQL authentication
and readiness explicitly.

## Before cutover

- Review and exercise the SQL adapter end-to-end, including production
  managed-identity login, recipe search and ordering parity, maintenance
  scripts, access controls, health checks, and concurrency.
- Verify continued independent SQL backups and alert delivery, and retain at
  least 90 days of recoverability. The staged-data backup has been restored
  and compared; Azure SQL free-tier point-in-time recovery is not a substitute.
- Reconcile against a fresh, verified Cosmos export. The current SQL snapshot is
  static and does not receive later writes.
- Obtain separate owner approval for a write freeze, deployment and cutover.
  Plan reconciliation of SQL writes if rolling back to Cosmos; do not delete the
  Cosmos account or evidence without separate approval.
