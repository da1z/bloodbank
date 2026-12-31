# Railway template for release validation

Prepare a draft in the [Railway template editor](https://docs.railway.com/templates/create). Keep the template and deployment link unpublished until hosted validation passes.

1. Add one GitHub service named Bloodbank from `da1z/bloodbank` at the candidate revision. Use the repository root and [railway.toml](railway.toml). It selects the Dockerfile, one replica and the [health check](https://docs.railway.com/deployments/healthchecks) at `/healthz`.
2. Attach a new private [persistent volume](https://docs.railway.com/volumes) at `/data` for each installation. Keep one writer. Allow downtime during replacement.
3. Enable [public networking](https://docs.railway.com/networking/public-networking) with a generated Railway domain and managed HTTPS. Route to port 8080. Keep request bodies and authorization headers out of logs.
4. Set these service variables in the template. Use the expressions literally. Do not copy values from a running bank.

| Variable | Template value | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | Match the domain target and health probe. The image binds to all container interfaces. |
| `BLOODBANK_HOST` | `${{RAILWAY_PUBLIC_DOMAIN}}` | Use the service’s [generated hostname](https://docs.railway.com/variables/reference) without a scheme or path. |
| `BLOODBANK_TOKEN` | `${{secret(64, "abcdef0123456789")}}` | Generate a fresh token once per install. Keep the value accessible to the owner under **Variables** and stable on redeploy. |
| `RAILWAY_RUN_UID` | `0` | Railway mounts volumes as root. The [start command](https://docs.railway.com/deployments/start-command) sets directory ownership and permissions, then drops to UID and GID 10001 before starting Bloodbank. |

Leave test variables unset. Check that the deployed service reads the repository config and the generated domain resolves before connecting. A missing mount or credential must prevent readiness.

## Before publishing

Follow the [owner walkthrough](README.md#set-up-your-bank) from two clean installs. Record the revision, region, client versions, inputs, elapsed time, pass counts and undocumented steps. Verify different credentials and isolated storage, denied cross-bank access, and zero private data in public pages or logs. Replace the service and check that the token, saved records and deadlines survive. Keep secrets, private addresses and memory text out of reports.
