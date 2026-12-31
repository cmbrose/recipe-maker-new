# Production deployment

The currently deployed app uses the Cosmos Mongo API. The NoSQL branch and
its staging account do not change production until a separately approved
cutover. The NoSQL workflow intentionally refuses to deploy unless
`PRODUCTION_DATA_BACKEND=nosql`, `PRODUCTION_NOSQL_DATABASE` names a verified
cutover database, and a dedicated `DATABASE_HEALTH_PROBE_TOKEN` is configured.
Do not set these merely to make CI pass.

The deployment uses the app's managed identity for Cosmos DB data-plane
access. It does not fetch or store Cosmos account keys. Provision database
roles, the readiness secret, a fresh verified import and an independent
backup before deploying. Public health endpoints are liveness only; the
authenticated readiness endpoint checks the database.

See [`scripts/BACKUP.md`](scripts/BACKUP.md) for staging status, migration,
recovery limitations and cutover prerequisites. Merging to `main` triggers
production deployment, so owner approval is required before merging.
