# Production deployment

Production uses Cosmos DB for NoSQL. The workflow refuses to deploy unless
`PRODUCTION_DATA_BACKEND=nosql`, `PRODUCTION_NOSQL_DATABASE` names a verified
cutover database, `PRODUCTION_WRITE_FREEZE` is explicitly `true` or `false`,
and a dedicated `DATABASE_HEALTH_PROBE_TOKEN` is configured. The normal
production freeze setting is `false`; `true` blocks application routes during
maintenance while leaving liveness and protected readiness available.

The deployment uses the app's managed identity for Cosmos DB data-plane
access. It does not fetch or store Cosmos account keys. Provision database
roles, the readiness secret and an independent backup must be maintained.
Public health endpoints are liveness only; the authenticated readiness
endpoint checks the database.

See [`scripts/BACKUP.md`](scripts/BACKUP.md) for backup status and recovery
limitations. Merging to `main` triggers production deployment, so owner
approval is required before merging.
