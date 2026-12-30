# Bloodbank

Bloodbank is a private memory bank for your AI assistants. One assistant can save a useful detail so another can pick up where you left off.

**Still in development.** The examples below show how Bloodbank will work. Connected agents can save permanent or temporary memories, search by keyword, and read or forget individual memories by ID. One-click installation is planned. [Follow progress on GitHub](https://github.com/da1z/bloodbank/issues?q=is%3Aissue%20is%3Aopen%20label%3Abloodbank-v1).

## From planning a trip to making dinner

While planning a vacation, you ask one assistant to save a note.

> Remember for the next seven days that our rental has a stovetop and a microwave, but no oven.

Later, at the grocery store, you open a different assistant connected to the same bank.

> Check what I saved about the rental. What can we make for dinner with pasta, spinach and a lemon?

It finds the kitchen note and suggests a one-pot lemon and spinach pasta you can cook on the stovetop. You didn’t have to find the original chat or explain the kitchen setup again.

## What would you like to remember?

| You ask | How long it stays in Bloodbank |
| --- | --- |
| “Remember that I prefer recipes in grams.” | Indefinitely |
| “For the next 15 minutes, remember that I parked on level 3 near the blue elevators.” | 15 minutes |
| “For the next two hours, remember that we’re meeting at the museum’s side entrance.” | 2 hours |
| “Remember our rental’s kitchen setup for a week.” | 7 days |

An assistant can search your saved notes by keyword or look up a specific memory. Once a memory expires, neither method will return it. Copies may still exist on disk, in backups or in chats where an assistant already used it.

## Who can see my memories?

Before you connect an assistant, check its tool permissions. It can save details on its own initiative or when you ask. Your client controls whether you see an approval prompt. Bloodbank does not automatically import chat history.

**Every assistant you connect can read, add and delete memories across the whole bank.** Only connect services you trust with everything you save. Your access token works like a password. Keep it in the app’s connection settings and out of your chats.

## How do I withdraw access?

Disconnecting one assistant leaves the shared token valid everywhere else. To withdraw access, change the token for the whole bank. This briefly interrupts all assistants.

1. Stop the running Bloodbank instance. Editing a secret alone leaves the old token working until the old process stops.
2. Generate a fresh random token in a password manager (for example, 32 random bytes encoded as hex). Replace `BLOODBANK_TOKEN` in your host’s secret settings. Keep both tokens out of chats, URLs, command history and logs.
3. Start one instance with the new secret, the same address and the same persistent volume. Keep the data directory unchanged. Once the bank is ready, even existing sessions using the old token receive HTTP 401.
4. Update the Bearer token in each trusted assistant’s private connection settings and reconnect to start a new session. Leave the others disconnected. If two assistants share a connection, separate them before giving one the new token.

Rotation preserves memory IDs, text, save times and original expiration times. It cannot erase copies an assistant already retrieved.

## How will I set it up?

The plan is to offer a **Deploy on Railway** button. You’ll sign in to Railway, review the [hosting costs](https://docs.railway.com/pricing/plans) and create your private bank. Then you’ll enter its web address and access token in each compatible assistant’s settings.

We’re looking at Claude, Grok Bot and ChatGPT. **None has been tested with Bloodbank yet.** Each app has different connection options. See the [compatibility notes](https://github.com/da1z/bloodbank/issues/3) for what we know so far.

## For contributors

Bloodbank is being built in [Blood](https://github.com/anomalyco/blood) as a self-hosted [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server. Start with the [contributor instructions](AGENTS.md), [decision map](https://github.com/da1z/bloodbank/issues/1) and [open implementation tickets](https://github.com/da1z/bloodbank/issues?q=is%3Aissue%20is%3Aopen%20label%3Aready-for-agent).

<details>
<summary>Development setup and MCP tools</summary>

Install [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28) and put `blood` on your PATH.

```sh
git clone https://github.com/da1z/bloodbank.git
cd bloodbank
blood pkg fetch
blood check
blood test
blood build --release -o bloodbank
```

### Start a private bank

Run one instance of `./bloodbank` behind a host-managed HTTPS reverse proxy. Keep the HTTP listener private and preserve the public Host, Origin, Authorization and MCP headers. Disable request body and credential logging on the proxy.

| Environment variable | Value |
| --- | --- |
| `BLOODBANK_TOKEN` | Required. Generate a new random token for each installation, such as 32 random bytes encoded as hex. Supply it through the host’s secret settings. |
| `BLOODBANK_HOST` | Required. Public hostname with any non-default port, without scheme or path. For example, `bank.example.org`. |
| `BLOODBANK_DATA_DIR` | Mount a private, writable persistent volume at this path (default `/data`). The service checks that its filesystem differs from its parent. Keep the database and its sidecars together. |
| `BLOODBANK_BIND` | Defaults to `127.0.0.1`. Set to `0.0.0.0` only on a private network behind the HTTPS proxy. |
| `PORT` | Internal HTTP port, default `8080`. |

Check `GET /healthz` for HTTP 200. The process exits on invalid startup configuration or unavailable storage. A lost or unwritable directory returns 503. Configure the client with `https://bank.example.org/mcp` using your own host. Send the token in the Bearer authorization header on every request. Keep it out of URLs, chats and logs. Clients may omit Origin or send the public HTTPS origin. Each client initializes with MCP 2025-11-25, retains its session ID and reinitializes after restart. Discovery returns the [available tools](#available-tools) listed below.

### Verify the connection

With Node.js 24.5 or later, OpenSSL on the PATH and Bash at `/bin/bash` for the file-size limit test, run the following after building. The suite sets `BLOODBANK_TEST_STORAGE=1` to allow ordinary temporary directories on a loopback listener. Deadline tests also set `BLOODBANK_TEST_CLOCK` to a file containing Unix milliseconds. Leave both variables unset for real banks. Tests use synthetic credentials and a local HTTPS proxy. All cleartext traffic stays on loopback.

```sh
npm ci --prefix tests
npm test --prefix tests
```

### Available tools

| Tool | Example arguments |
| --- | --- |
| `save_memory` | `{"content":"Our rental has a stovetop and a microwave, but no oven.","expires_in":"7d"}` |
| `search_memories` | `{"query":"rental","limit":10}` |
| `get_memory` | `{"id":"<id returned by save>"}` |
| `forget_memory` | `{"id":"<id returned by save>"}` |

Each save returns a new `id` and `saved_at` in Unix milliseconds. Lookup returns those fields and the exact original `content`. All tools return structured JSON with a text fallback.

Saving a correction leaves the original intact. Only on explicit request, use `forget_memory` with the exact ID (32 lowercase hexadecimal characters). Success returns `{"absent":true}` even if the ID was already forgotten, expired or unknown. If forgetting fails, the new save still stands. Forgetting cannot erase earlier chats or backups.

Omit `expires_in` for permanent storage. For a fixed lifetime, use a positive whole number followed by `m` (minutes), `h` (hours) or `d` (24-hour days), such as `45m`, `12h` or `7d`. Save, lookup and search matches include `expires_at` in Unix milliseconds for temporary memories. Reads never extend the deadline. At or after that instant, search excludes the memory and lookup reports it as missing.

Search returns `matches` newest first, each with `id`, `saved_at` and `preview`. Every query word must appear as a whole word anywhere in the original, in any order. Case is ignored and accents matter. A miss returns an empty list. Try different keywords or narrow the query when `has_more` is true. The default limit is 10 and the allowed range is 1–50.

Previews show up to 500 Unicode code points followed by `[truncated X chars more]` if text was omitted. Use `get_memory` with a match’s ID to read the full text.

The first release targets Streamable HTTP with a Bearer token, SQLite on a persistent volume and a portable Docker image. See the [storage probe](https://github.com/da1z/bloodbank/issues/4) and [hosting comparison](https://github.com/da1z/bloodbank/issues/2). Use synthetic memories in tests and reports.

</details>

## License

[MIT](LICENSE)
