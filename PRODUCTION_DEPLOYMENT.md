# Production deployment

The GitHub Actions workflow [deploy-container-app.yml](.github/workflows/deploy-container-app.yml)
runs on pushes to `main` and manual dispatch, after the reusable CI checks.
Merging to `main` deploys to production; obtain owner approval before merging.
It builds the standalone Docker image, pushes `latest` and the commit SHA to
Azure Container Registry, updates the existing Azure Container App and checks
authenticated database readiness. It sets one replica minimum and maximum.

## Configuration

The workflow uses GitHub OIDC and these repository variables:

| Variable | Purpose |
| --- | --- |
| `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | Azure login identity and subscription. |
| `PRODUCTION_NOSQL_DATABASE` | Verified cutover database; must match `recipe-maker-cutover-[a-z0-9]{6,32}`. |
| `PRODUCTION_WRITE_FREEZE` | Explicitly `true` or `false`. Normal operation is `false`. |
| `MCP_AUTH_ISSUER`, `MCP_RESOURCE_URL` | MCP OAuth issuer and resource; see [MCP_INTEGRATION.md](MCP_INTEGRATION.md). Both must be configured to enable MCP. |

GitHub Actions secrets are `AUTH_SECRET`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, and `DATABASE_HEALTH_PROBE_TOKEN`. The readiness token
must be a dedicated 43–128 character base64url value. Store secrets in GitHub,
not the repository. The workflow copies them into Container App secrets and
sets `AUTH_URL=https://brose-recipes.com`. Configure the matching Google
callback as described in [GOOGLE_OAUTH_SETUP.md](GOOGLE_OAUTH_SETUP.md).

The workflow sets the production Cosmos endpoint, database, and
`COSMOS_IDENTITY_MODE=managed`. The app's managed identity needs database-scoped
NoSQL data-plane roles; no account keys are used. The existing app, registry,
identity, database/containers, backup and their permissions must be provisioned
separately. The workflow uses `--replace-env-vars`: manual environment changes
not represented there will not persist across deployments.

## Monitoring and readiness

`/api/live` and `/api/health` report liveness only. `/api/ready` checks the
database with `Authorization: Bearer <DATABASE_HEALTH_PROBE_TOKEN>`; it returns
401 for a missing or incorrect token and 503 for invalid/missing token
configuration. Avoid exposing the token in shell history, URLs or logs.

The workflow looks up the connection string of the existing
`recipe-maker-insights` Application Insights component and supplies it to the
Container App as `APPLICATIONINSIGHTS_CONNECTION_STRING` via a secret.
The Node.js server enables Azure Monitor when that variable is present.
The lookup tolerates failure and emits an empty value, so a successful lookup
and subsequent telemetry must be verified; do not assume deployment alone
provisions or verifies monitoring. Request JSON logs can be queried in Log
Analytics with:

```kusto
ContainerAppConsoleLogs_CL | extend r = parse_json(Log_s) | where r.type == "request"
```

For a new environment, obtain owner approval and provision a workspace-based
Application Insights component through the Azure portal, then configure the
workflow to look up that component and deploy its connection string through a
Container App secret. Verify telemetry in that environment. Do not run
`scripts/setup-app-insights.sh` against the Container App: it targets the
retired Static Web App workflow and changes Azure resources. It is retained
as legacy tooling, not a supported Container Apps provisioning command.

When `PRODUCTION_WRITE_FREEZE=true`, the proxy blocks application routes with
503; only liveness and protected readiness remain available. This is broader
than blocking writes. Follow [scripts/BACKUP.md](scripts/BACKUP.md) for
independent backups and restore drills. Confirm the selected database and
freeze state before deployment or maintenance.
