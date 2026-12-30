# Bloodbank

Bloodbank is a private memory bank for your AI assistants. Tell one assistant what you’d like it to remember, then let another pick up where you left off. You choose what to save and how long to keep it.

**Still in development.** The examples below show how Bloodbank will work. There’s no working server or install button yet. [Follow progress on GitHub](https://github.com/da1z/bloodbank/issues?q=is%3Aissue%20is%3Aopen%20label%3Abloodbank-v1).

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

An assistant can search your saved notes by keyword or look up a specific memory. Once a memory expires, neither method will return it. Copies may still exist in backups or in chats where an assistant already used it.

## Who can see my memories?

You’ll run your own copy of Bloodbank. It stores the notes you ask an assistant to save. It won’t automatically import your chat history.

**Every assistant you connect can read and add memories across the whole bank.** Only connect services you trust with everything you save. Your access token works like a password. Keep it in the app’s connection settings and out of your chats.

## How will I set it up?

The plan is to offer a **Deploy on Railway** button. You’ll sign in to Railway, review the [hosting costs](https://docs.railway.com/pricing/plans) and create your private bank. Then you’ll enter its web address and access token in each compatible assistant’s settings.

We’re looking at Claude, Grok Bot and ChatGPT. **None has been tested with Bloodbank yet.** Each app has different connection options. See the [compatibility notes](https://github.com/da1z/bloodbank/issues/3) for what we know so far.

## For contributors

Bloodbank is being built in [Blood](https://github.com/anomalyco/blood) as a self-hosted [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server. Start with the [contributor instructions](AGENTS.md), [decision map](https://github.com/da1z/bloodbank/issues/1) and [open implementation tickets](https://github.com/da1z/bloodbank/issues?q=is%3Aissue%20is%3Aopen%20label%3Aready-for-agent).

<details>
<summary>Development setup and planned MCP tools</summary>

Install [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28) and put `blood` on your PATH.

```sh
git clone https://github.com/da1z/bloodbank.git
cd bloodbank
blood check
blood test
blood run
```

The starter package has one test and prints `hello from bloodbank`. It doesn’t start a server.

| Planned tool | Example arguments |
| --- | --- |
| `save_memory` | `{"content":"Our rental has a stovetop and a microwave, but no oven.","expires_in":"7d"}` |
| `search_memories` | `{"query":"rental","limit":5}` |
| `get_memory` | `{"id":"<id returned by save>"}` |

Omit `expires_in` for indefinite retention. Otherwise use a positive whole number followed by `m`, `h` or `d`, as in `15m`, `2h` or `7d`. A day is 24 hours. The server will return the deadline in UTC.

The first release targets Streamable HTTP with a Bearer token, SQLite on a persistent volume and a portable Docker image. See the [storage probe](https://github.com/da1z/bloodbank/issues/4) and [hosting comparison](https://github.com/da1z/bloodbank/issues/2). Use synthetic memories in tests and reports.

</details>

## License

[MIT](LICENSE)
