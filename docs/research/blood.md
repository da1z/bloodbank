# Blood for one private bank

[Check Blood’s MCP and durable storage support](https://github.com/da1z/bloodbank/issues/4), 2026-12-30. This early probe ran in a separate temporary package on macOS arm64. It used substring matching. Bloodbank now implements [whole-word keyword search](../../GLOSSARY.md) and uses `expires_at` for deadlines.

## Build and transport

Pin [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28). With [`.Blood` dependencies](https://github.com/anomalyco/blood/blob/v0.0.28/docs/guide/packages.md) on `mcp`, `mcp.http`, `http` and `bsqlite`, `blood pkg lock` verified 10 packages at `c3b7430`. Review capabilities with `blood pkg add NAME --dry-run`. Grant `schedule` Clock, `tls` Fs and `tls.io` Fs and Net through `http`. Commit the lockfile.

Use matching glibc Linux builder and runtime images. Verify the architecture-specific archive against the release checksums and keep its bundled std-store. [Blood requires Clang 16+ and a supported CPU](https://github.com/anomalyco/blood/blob/v0.0.28/README.md). [The compiler excludes musl and binaries link against the builder’s libc](https://github.com/anomalyco/blood/blob/v0.0.28/docs/releasing.md). Fetch locked packages, run `blood check`, `blood test` and `blood build --release -o bloodbank`, then launch in the runtime image.

Use [Streamable HTTP](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/mcp/http/README.md) with hosting-provider TLS because Blood warns against production use of its TLS. For 2025-11-25, retain the session header and reinitialize after restart. The adapter’s stateless mode is for 2026-07-28. A test constructing [Server.Config](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/mcp/http/types.blood#L178-L187) confirmed the dual-era default (1/1). Configure allowed hosts and origins explicitly. Require one valid Bearer credential before [dispatching POST, GET or DELETE](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/mcp/http/adapter.blood#L114-L220), including requests carrying a session ID.

## Durable recall and expiration

Use one serialized [bsqlite writer](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/bsqlite/README.md) in a private persistent directory with sidecars. Use a random hash key for untrusted input, retain full synchronization, [bind parameters](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/bsqlite/database.blood#L342-L368) and acknowledge only after commit. Reopen after uncertain publication and check the saved ID before retrying. The SQL clock starts frozen. Bind one server wall time per operation in the same integer units as expiration. Apply `expires IS NULL OR expires > ?` before any limit, snippet or count and on reads by ID.

To reproduce the probe, use `Database.open_rw` to commit three rows in one transaction. IDs 1 and 2 share a substring. Only 1 expires at 100. ID 3 is a permanent distractor. Close, launch a fresh process on the file and run `query_params` with the predicate above. Check ID 1 directly and search with `instr(body, ?) > 0 ORDER BY id LIMIT ?` capped at two. All 6/6 comparisons matched.

| Bound time | Rows for ID 1 | Ordered search IDs |
| --- | --- | --- |
| 99 | 1 | 1, 2 |
| 100 | 0 | 2 |
| 101 | 0 | 2 |

Literal substring search bounds output but can scan the bank. Cap inputs and results. Consider [FTS5](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/bsqlite/README.md#file-format-and-sql-support) if measured workload or matching needs justify indexing.

The probe did not cover Linux, HTTP, crash recovery or backups. The [integration suite](../../tests/bank.test.mjs) now covers HTTPS sessions, failed commits, local backup restoration and abrupt container replacement on Linux. See the [hosting notes](hosting.md) for the remaining hosted checks.
