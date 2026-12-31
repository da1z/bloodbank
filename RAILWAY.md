# Railway template for release validation

Prepare a draft in the [Railway template editor](https://docs.railway.com/templates/create). Keep the template and deployment link unpublished until hosted validation passes.

1. Add one GitHub service named Bloodbank from `da1z/bloodbank` at the candidate revision. Use the repository root so Railway detects the [Dockerfile](Dockerfile). Leave the build and start commands blank. Keep one replica and set the [health check](https://docs.railway.com/deployments/healthchecks) path to `/healthz`.
2. Attach a new private [persistent volume](https://docs.railway.com/volumes) at `/data` for each installation. Keep one writer. Allow downtime during replacement.
3. Enable [public networking](https://docs.railway.com/networking/public-networking) with a generated Railway domain and managed HTTPS. Route to port 8080. Keep request bodies and authorization headers out of logs.
4. Set these service variables in the template. Use the expressions literally. Do not copy values from a running bank.

| Variable | Template value | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | Match the domain target and health probe. The image binds to all container interfaces. |
| `BLOODBANK_HOST` | `${{RAILWAY_PUBLIC_DOMAIN}}` | Use the service’s [generated hostname](https://docs.railway.com/variables/reference) without a scheme or path. |
| `BLOODBANK_TOKEN` | `${{secret(64, "abcdef0123456789")}}` | Generate a fresh token once per install. Keep the value accessible to the owner under **Variables** and stable on redeploy. |
| `RAILWAY_RUN_UID` | `0` | Railway mounts volumes as root. The image entrypoint sets directory ownership and permissions, then drops to UID and GID 10001 before starting Bloodbank. |

Leave test variables unset. Check that Railway built the repository Dockerfile and the generated domain resolves before connecting. A missing mount or credential must prevent readiness.

## Before publishing

Follow the [owner walkthrough](README.md#set-up-your-bank) from two clean installs. Record the revision, region, client versions, inputs, elapsed time, pass counts and undocumented steps. Verify different credentials and isolated storage, denied cross-bank access, and zero private data in public pages or logs. Replace the service and check that the token, saved records and deadlines survive. Keep secrets, private addresses and memory text out of reports.

## Validation record for 2026-12-30

**Release on hold.** The owner authorized local checks only. No Railway account was used, no charges were incurred and no template or button was published. Hosted installations completed 0 of 2. Setup time, required inputs and undocumented steps remain unmeasured.

The local [setup preview](README.md#set-up-your-bank) puts costs, client requirements and whole-bank access before signup. At review time GitHub `main` was at `575fad8`. It lacked both the candidate and the `#try-the-handoff` section linked from the welcome page. Make the candidate available to Railway and verify that link from the staged walkthrough before testing the route.

### Local evidence

Tested a clean archive of `abc2026` on macOS 26.6.2 arm64 with Blood 0.0.28, Node.js 24.18.0 and MCP TypeScript SDK 1.32.3 (protocol 2025-11-25). Used only disposable data and locally generated credentials.

- Ran the [contributor checks](README.md#for-contributors) and release build. Blood check passed, Blood tests passed 1/1 and native integration tests passed 23/23.
- Built the Dockerfile on Linux arm64 with Docker Engine 29.5.2. Both [Docker checks](README.md#verify-the-connection) passed (2/2).
- Ran a separate two-bank rehearsal through local HTTPS proxies, once natively and once in Docker (2/2). For the Docker run, started each container as root with the start command from [the original railway.toml](https://github.com/da1z/bloodbank/blob/abc2026bccee0a5c2d04f63142a451893d4ead25/railway.toml), port 8080 and a fresh named volume mounted at `/data` with `nocopy`. Reused the same volume and token on replacement.
- Session A saved the seven-day sample and a permanent control. Session B searched by the sample keyword alone, then fetched the result by ID and matched the exact text. After replacement, a fresh session retrieved both records with unchanged metadata.
- Checked both banks for isolation. Each rejected the other's token and missing credentials with 401 and a disallowed origin with 403. Rejected writes left the control search unchanged. Neither bank returned the other bank's control by ID. No credential or control markers appeared in the checked public responses or service logs.

### Remaining release gates

1. Obtain approval for the source push, Railway workspace, draft template and spending limit for two disposable installations.
2. Run the walkthrough above from a clean session for each installation without developer tools. Check Railway-generated secrets, separate volumes, managed HTTPS, readiness, access denial, public responses and hosted logs. Repeat the handoff and redeploy checks. Record each result and any extra steps. Local SDK results establish no named app support.
3. Submit the hosted evidence for owner review. Only after all checks pass and the owner approves publication, publish the template and button and repeat the published route from a clean session.
