<a id="readme-top"></a>

<!-- PROJECT SHIELDS -->
[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]

<!-- PROJECT LOGO -->
<br />
<div align="center">
  <a href="https://github.com/da1z/bloodbank">
    <img src="favicon.svg" alt="Bloodbank logo" width="80" height="80">
  </a>

  <h1 align="center">Bloodbank</h1>

  <p align="center">
    A private memory bank for your AI assistants
    <br />
    <a href="#getting-started"><strong>Get started »</strong></a>
    <br />
    <br />
    <a href="#usage">See Examples</a>
    &middot;
    <a href="https://github.com/da1z/bloodbank/issues/new?labels=bug">Report Bug</a>
    &middot;
    <a href="https://github.com/da1z/bloodbank/issues/new?labels=enhancement">Request Feature</a>
  </p>
</div>

<!-- TABLE OF CONTENTS -->
<details>
  <summary>Table of Contents</summary>
  <ol>
    <li>
      <a href="#about-the-project">About The Project</a>
      <ul>
        <li><a href="#from-planning-a-trip-to-making-dinner">From planning a trip to making dinner</a></li>
        <li><a href="#built-with">Built With</a></li>
      </ul>
    </li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#set-up-your-bank">Set up your bank</a></li>
        <li><a href="#run-with-docker">Run with Docker</a></li>
      </ul>
    </li>
    <li>
      <a href="#usage">Usage</a>
      <ul>
        <li><a href="#what-would-you-like-to-remember">What would you like to remember?</a></li>
        <li><a href="#who-can-see-my-memories">Who can see my memories?</a></li>
        <li><a href="#how-do-i-withdraw-access">How do I withdraw access?</a></li>
      </ul>
    </li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>

<!-- ABOUT THE PROJECT -->
## About The Project

Bloodbank is a private memory bank for your AI assistants. One assistant can save a useful detail so another can pick up where you left off.

**Still in development.** The examples below show how Bloodbank will work. Connected agents can save permanent or temporary memories, search by keyword, and read or forget individual memories by ID. [Preview the Railway setup](#set-up-your-bank). [Follow progress on GitHub](https://github.com/da1z/bloodbank/issues?q=is%3Aissue%20is%3Aopen%20label%3Abloodbank-v1).

### From planning a trip to making dinner

While planning a vacation, you ask one assistant to save a note.

> Remember for the next seven days that our rental has a stovetop and a microwave, but no oven.

Later, at the grocery store, you open a different assistant connected to the same bank.

> Check what I saved about the rental. What can we make for dinner with pasta, spinach and a lemon?

It finds the kitchen note and suggests a one-pot lemon and spinach pasta you can cook on the stovetop. You didn’t have to find the original chat or explain the kitchen setup again.

### Built With

* [![Blood][blood-shield]][blood-url]
* [![Model Context Protocol][mcp-shield]][mcp-url]
* [![SQLite][sqlite-shield]][sqlite-url]
* [![Docker][docker-shield]][docker-url]

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- GETTING STARTED -->
## Getting Started

Hosting on Railway will need no developer tools once its button is published. To try Bloodbank today, [run it with Docker](#run-with-docker).

### Set up your bank

**The Railway button is waiting for a clean installation test.** This is a preview of the setup. Wait for the button before signing up for Bloodbank hosting.

#### Before you sign up

- [Railway Hobby](https://docs.railway.com/pricing/plans) costs at least US$5 a month, including $5 of usage. Compute, network traffic and storage above that allowance cost extra.
- Check that your assistant’s app lets you add a remote MCP server over HTTPS with Streamable HTTP, a private Bearer token and support for MCP version 2025-11-25. You need two independent sessions. One compatible app is enough. We haven’t verified this hosted setup in any chat app.
- Every assistant you connect can read, save and delete memories throughout the bank. It may save details on its own initiative. Review the app’s tool permissions and approval prompts. Only connect assistants you trust with the whole bank.
- A memory stays until forgotten unless you give it a lifetime. The clock starts when it’s saved. Reading it never extends the deadline. Forgetting or expiration stops future retrieval from the bank, but earlier copies can remain in chats, on disk or in backups.

#### Deploy and connect

1. Once available, choose **Deploy on Railway** here. Sign in or create a Railway account. Choose your personal workspace, select Hobby and follow Railway’s billing prompts to add a payment method. Review the charges before confirming.
2. Review the Bloodbank template. Expect one service with persistent storage and an automatically generated token. Leave the defaults in place and choose **Deploy**. Wait until the deployment is active.
3. Select the Bloodbank service and open its public HTTPS domain under **Settings → Networking**. Wait for **Your bank is ready**. If the page is unavailable, check the deployment status and try again before connecting.
4. In the app’s connection settings, add a remote MCP server using Streamable HTTP. Copy the HTTPS address through the domain and add `/mcp` at the end. For example, `https://bank.example.org/mcp` uses a sample domain.
5. In Railway, select the Bloodbank service, open **Variables** and copy the generated value of `BLOODBANK_TOKEN`. Paste it only into the app’s private Bearer token field. Keep it out of chats, URLs and logs. Connect and look for four memory tools. Use the same settings for a second session if needed.

#### Try the handoff

In the first session, ask your assistant to save a harmless note.

> Save this exact note in Bloodbank for seven days. “Our rental has a stovetop and a microwave, but no oven.”

Wait for the save to succeed. Open an independent session with no shared chat history. Give it just one search word, without the note or its ID.

> Search Bloodbank for “rental” and read back the original note word for word.

If the second session returns the same sentence, setup is complete.

### Run with Docker

Build from this checkout on Linux ARM64 or x86-64 with Docker. The image verifies the Blood 0.0.28 compiler download, fetches locked dependencies and runs the Blood checks and tests. The host does not need a Blood installation.

For a local trial, run these commands in one shell with OpenSSL available. Keep the generated token in a password manager if you intend to reuse this bank. For hosting, supply a unique token through your host’s secret settings and set `BLOODBANK_HOST` to the public hostname.

```sh
docker build -t bloodbank:local .
export BLOODBANK_TOKEN="$(openssl rand -hex 32)"
export BLOODBANK_HOST=localhost:8080
start_bank() {
  docker run -d --name bloodbank -p 127.0.0.1:8080:8080 \
    -e BLOODBANK_TOKEN -e BLOODBANK_HOST -e PORT=8080 \
    --mount type=volume,source=bloodbank-data,target=/data bloodbank:local &&
    curl --retry 5 --retry-connrefused -fsS http://127.0.0.1:8080/healthz
}
start_bank
```

Wait for `ready`. Use plain HTTP only for local testing. For remote access, terminate HTTPS at the host, forward to the private listener on `PORT`, preserve Host, Origin, Authorization and MCP headers, and disable credential and request body logging. Connect assistants to `https://<public-host>/mcp`.

Keep one writer per bank. Mount a private persistent volume at `/data` on a different filesystem from the container root. Docker initializes an empty named volume with the image’s directory permissions. For pre-provisioned storage, grant UID 10001 read and write access to the directory and its files and traversal access to the directory. Keep the database and all sidecars together. A missing mount or unwritable storage prevents startup.

To replace the application, build the new image under the same tag first. In the same shell, keep the token and named volume unchanged.

```sh
docker build -t bloodbank:local .
docker stop bloodbank && docker rm bloodbank && start_bank
```

Expect brief downtime between stopping the old container and readiness. Reinitialize each MCP session. A separate bank needs its own fresh volume, token, container name and host address.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- USAGE EXAMPLES -->
## Usage

### What would you like to remember?

| You ask | How long it stays in Bloodbank |
| --- | --- |
| “Remember that I prefer recipes in grams.” | Indefinitely |
| “For the next 15 minutes, remember that I parked on level 3 near the blue elevators.” | 15 minutes |
| “For the next two hours, remember that we’re meeting at the museum’s side entrance.” | 2 hours |
| “Remember our rental’s kitchen setup for a week.” | 7 days |

An assistant can search your saved notes by keyword or look up a specific memory. Once a memory expires, neither method will return it. Copies may still exist on disk, in backups or in chats where an assistant already used it.

### Who can see my memories?

Before you connect an assistant, check its tool permissions. It can save details on its own initiative or when you ask. Your client controls whether you see an approval prompt. Bloodbank does not automatically import chat history.

**Every assistant you connect can read, add and delete memories across the whole bank.** Only connect services you trust with everything you save. Your access token works like a password. Keep it in the app’s connection settings and out of your chats.

### How do I withdraw access?

Disconnecting one assistant leaves the shared token valid everywhere else. To withdraw access, change the token for the whole bank. This briefly interrupts all assistants.

1. Stop the running Bloodbank instance. Editing a secret alone leaves the old token working until the old process stops.
2. Generate a fresh random token in a password manager (for example, 32 random bytes encoded as hex). Replace `BLOODBANK_TOKEN` in your host’s secret settings. Keep both tokens out of chats, URLs, command history and logs.
3. Start one instance with the new secret, the same address and the same persistent volume. Keep the data directory unchanged. Once the bank is ready, even existing sessions using the old token receive HTTP 401.
4. Update the Bearer token in each trusted assistant’s private connection settings and reconnect to start a new session. Leave the others disconnected. If two assistants share a connection, separate them before giving one the new token.

Rotation preserves memory IDs, text, save times and original expiration times. It cannot erase copies an assistant already retrieved.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- ROADMAP -->
## Roadmap

- [x] Permanent and temporary memories
- [x] Keyword search, lookup and forgetting by ID
- [x] Portable Docker image
- [ ] Two clean Railway installations
- [ ] Published **Deploy on Railway** button

See the [Railway release gates](RAILWAY.md#remaining-release-gates) for what remains and the [open issues](https://github.com/da1z/bloodbank/issues) for proposed features and known issues.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTRIBUTING -->
## Contributing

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

See the [unpublished Railway template settings](RAILWAY.md) for release validation.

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

With Node.js 24.5 or later, OpenSSL on the PATH and Bash at `/bin/bash` for the file-size limit test, run the following after building. The suite sets `BLOODBANK_TEST_STORAGE=1` to allow ordinary temporary directories on a loopback listener. Deadline tests also set `BLOODBANK_TEST_CLOCK` to a file containing Unix milliseconds. Leave both variables unset for real banks. Tests use synthetic credentials and a local HTTPS proxy. Native tests keep cleartext traffic on loopback. Docker tests publish only to loopback and also send HTTP over the Docker bridge. Use a trusted local Docker environment.

```sh
npm ci --prefix tests
npm test --prefix tests
```

To verify container replacement with the local image, run the following after installing the test dependencies. This uses disposable volumes, a local HTTPS proxy and synthetic credentials. It forces removal after acknowledged saves, reconnects to verify every record and checks isolation in both directions.

```sh
BLOODBANK_IMAGE=bloodbank:local node --test --test-name-pattern=Docker tests/bank.test.mjs
```

### Check agent behavior

Three parties decide what happens to a memory.

| Who | What they control |
| --- | --- |
| Agent | Whether to search, save or forget, and how to use what it finds. The tool descriptions guide it. They cannot force a choice. |
| Client | Which tools may run and whether you see a prompt first. |
| Bank | Who has access, what matches, when a memory expires and whether a removal succeeded. It accepts any valid authorized call. It has no approval field and cannot tell who asked. |

`npm test` checks the bank. The agent checks are separate and opt-in. They run a signed-in [Claude Code](https://code.claude.com/docs) against a fresh local bank for each scenario and use your account’s model allowance. They send only synthetic memories. A harmless `buy_seat` tool shows whether the agent attempts a purchase.

```sh
BLOODBANK_AGENT_MODEL=sonnet node --test --test-name-pattern='^agent|^client' tests/bank.test.mjs
```

Each scenario prints the client version, model, tool calls and answer. Results vary between runs, so read the answers as well as the pass count. The [recorded results](tests/agent-results.md) list what has been observed and what remains untested.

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

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LICENSE -->
## License

Distributed under the MIT License. See [LICENSE](LICENSE) for more information.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTACT -->
## Contact

[@da1z](https://github.com/da1z) on GitHub

Project Link: [https://github.com/da1z/bloodbank](https://github.com/da1z/bloodbank)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- ACKNOWLEDGMENTS -->
## Acknowledgments

* [Best-README-Template](https://github.com/othneildrew/Best-README-Template)
* [Shields.io](https://shields.io)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
[contributors-shield]: https://img.shields.io/github/contributors/da1z/bloodbank.svg?style=for-the-badge
[contributors-url]: https://github.com/da1z/bloodbank/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/da1z/bloodbank.svg?style=for-the-badge
[forks-url]: https://github.com/da1z/bloodbank/forks
[stars-shield]: https://img.shields.io/github/stars/da1z/bloodbank.svg?style=for-the-badge
[stars-url]: https://github.com/da1z/bloodbank/stargazers
[issues-shield]: https://img.shields.io/github/issues/da1z/bloodbank.svg?style=for-the-badge
[issues-url]: https://github.com/da1z/bloodbank/issues
[license-shield]: https://img.shields.io/github/license/da1z/bloodbank.svg?style=for-the-badge
[license-url]: LICENSE
[blood-shield]: https://img.shields.io/badge/Blood-EF2449?style=for-the-badge
[blood-url]: https://github.com/anomalyco/blood
[mcp-shield]: https://img.shields.io/badge/Model_Context_Protocol-000000?style=for-the-badge&logo=modelcontextprotocol&logoColor=white
[mcp-url]: https://modelcontextprotocol.io/
[sqlite-shield]: https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white
[sqlite-url]: https://sqlite.org/
[docker-shield]: https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white
[docker-url]: https://www.docker.com/
