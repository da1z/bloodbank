# Hosting one private bank

On 2026-12-30, we reviewed host documentation for [Choose a one-click host and a durable deployment layout](https://github.com/da1z/bloodbank/issues/2). The pricing and provider comparisons below reflect that review. See [Railway setup](../../RAILWAY.md) for the current template settings.

The owner authorizes A to save two synthetic memories and B to search and read the same bank. B should still find the permanent memory after an upgrade, even if the other has expired.

## Choose Railway Hobby

Run one service with embedded storage. [Railway Hobby](https://docs.railway.com/pricing/plans) has a $5 monthly minimum including $5 of usage. Compute, egress and storage can raise the bill. Volume storage costs $0.15/GB per month. Accept [brief downtime on redeploy and no replicas](https://docs.railway.com/volumes/reference) for a single owner.

[Render’s button](https://render.com/docs/deploy-to-render) offers a versioned [Blueprint with generated secrets](https://render.com/docs/blueprint-spec) and [managed HTTPS](https://render.com/docs/web-services). [Paid web services start at $7/month plus $0.25/GB for disk](https://render.com/articles/best-netlify-alternatives-in-2026). [Disks interrupt redeploys](https://render.com/docs/disks) and get daily snapshots for seven days. Render warns against restoring custom databases from these snapshots. Revisit Render if Railway costs more in practice or requires undocumented setup.

## What the button should do

Use a [GitHub template](https://docs.railway.com/templates/create) with a [root Dockerfile](https://docs.railway.com/builds/dockerfiles) pinning the Linux toolchain. Generate `BLOODBANK_TOKEN` with `${{secret(64, "abcdef0123456789")}}` per install. Enable [managed HTTPS](https://docs.railway.com/networking/public-networking) for `/mcp`. Listen on `0.0.0.0:$PORT`. Return 200 from [`/healthz`](https://docs.railway.com/deployments/healthchecks) only once ready, without private data. Attach [`/data`](https://docs.railway.com/volumes) and initialize it at startup. Fail closed on missing credentials or a missing or unwritable mount.

The owner [reviews and deploys](https://docs.railway.com/templates/deploy), configures the HTTPS URL and bearer token in compatible clients, and chooses when to [apply updates](https://docs.railway.com/templates/updates). Keep credentials out of URLs. Enable [daily backups](https://docs.railway.com/volumes/backups) manually. They retain six days and incur incremental storage charges. Restores stay in the same project and environment. Wiping the volume removes its backups. Keep a protected, consistent export elsewhere. Expired data may remain in copies.

## Hosted check on 2026-12-31

One Railway bank passed a live HTTPS check with two independent MCP SDK sessions. The welcome page and health endpoint returned 200. Missing and invalid credentials returned 401. Both sessions discovered all four tools. One saved a synthetic memory with a five-minute lifetime. The other found it by keyword and read the exact text. After explicit removal, both lookup and search confirmed it was gone.

The check did not establish the deployed revision, observe the deadline pass, exercise a hosted redeploy or restore, or compare two clean installations.

## Proof required before publishing

First replace a local container using the same volume. Then repeat on two clean installs from an unpublished template. Record revision, region, client versions, steps, time and pass counts. Require zero undocumented steps.

* B finds and reads both IDs and exact contents before expiration. Back up now.
* Replace the service and restore a separate copy. At and after expiration, each bank returns only the permanent memory by search and ID.
* Require distinct install tokens, no cross-bank reads, zero successful unauthorized calls and no tokens or memory text in logs or health responses.
