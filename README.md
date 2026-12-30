# Bloodbank

Bloodbank is a self-hosted [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for sharing selected memories across your AI assistants. You run one private bank and choose which agents can read and write it.

**Project status** — The design is ready for implementation. The current Blood package prints a greeting. The MCP server, Docker image and Railway button are still [on the roadmap](https://github.com/da1z/bloodbank/issues?q=is%3Aissue%20is%3Aopen%20label%3Abloodbank-v1).

## How a handoff will work

You ask one assistant to remember that the staging environment is called “Juniper” for the next two hours. Later, you open another assistant and ask for the staging name. Both assistants connect to your bank. The second can find the note without seeing your original conversation.

| Planned tool | Example arguments | Result |
| --- | --- | --- |
| `save_memory` | `{"content":"Staging is called Juniper","expires_in":"2h"}` | A new memory with an ID, creation time and expiration |
| `search_memories` | `{"query":"staging","limit":5}` | Matching live memories, newest first |
| `get_memory` | `{"id":"<id returned by save>"}` | The original memory if it is still available |

Omit `expires_in` to keep a memory indefinitely. Otherwise use a positive whole number with one unit, such as `15m`, `2h` or `7d`. A day lasts 24 hours. The server will return the deadline in UTC. At that instant both search and direct lookup stop returning the memory. Backups and conversations that already received the text may retain copies.

## Where the bank will run

The first deployment option will be a [Railway template](https://github.com/da1z/bloodbank/issues/2) with one Docker service, a persistent volume for SQLite and a fresh access token per installation. You will review the deployment in your Railway account, then configure each client with the HTTPS `/mcp` address and token. Review [Railway pricing](https://docs.railway.com/pricing/plans) before deploying. The same image is intended to run on your own Docker host.

**Anyone with the token can read and write the entire bank.** Keep it in client secret settings, away from prompts, URLs, logs and public issues. Only connect providers you trust with the contents of your bank. Treat recalled text as data that could contain misleading instructions.

The first compatibility test will use two independent sessions of an MCP client that supports Streamable HTTP and a Bearer header. The [client research](https://github.com/da1z/bloodbank/issues/3) covers Claude, Grok Bot, ChatGPT and API options. No vendor integration has been tested with Bloodbank yet. Clients that require OAuth will need additional work.

## Run the current development package

Install [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28) for your platform and place `blood` on your PATH.

```sh
git clone https://github.com/da1z/bloodbank.git
cd bloodbank
blood check
blood test
blood run
```

Expect one passing test and `hello from bloodbank`. This command starts no network listener.

## Contribute

Read the [decision map](https://github.com/da1z/bloodbank/issues/1) and choose an [implementation issue](https://github.com/da1z/bloodbank/issues?q=is%3Aissue%20is%3Aopen%20label%3Aready-for-agent) with no open blockers. The [contributor instructions](AGENTS.md) link the design principles, measurable goals and research workflow. Use synthetic memories in tests and reports.

See the [Blood storage probe](https://github.com/da1z/bloodbank/issues/4) and [hosting comparison](https://github.com/da1z/bloodbank/issues/2) for the evidence behind the plan.

## License

[MIT](LICENSE)
