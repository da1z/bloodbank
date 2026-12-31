# Connecting agents to one private bank

Documentation review for [Verify how ChatGPT, Claude and Grok can share a private MCP server](https://github.com/da1z/bloodbank/issues/3), 2026-12-30. The table records the options documented at the time of the review. For observed client behavior, see the [local Claude Code results](../../tests/agent-results.md).

The owner authorizes two agents to read and write the whole bank. A saves a permanent marker and a different expiring marker. B knows only a shared search term and must recover both.

## Start with a Bearer token

Serve [Streamable HTTP dated 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) at HTTPS `/mcp`. Keep [Blood v0.0.28’s bounded sessions](https://github.com/anomalyco/blood/tree/v0.0.28/pkg/mcp/http#supported-server-protocol-surface). Echo the issued `Mcp-Session-Id` on subsequent requests. A session ID never grants access. Validate any Origin against an allowlist and reject invalid origins with 403.

Require a random per-install `BLOODBANK_TOKEN` in [Authorization on every request](https://www.rfc-editor.org/rfc/rfc6750.html#section-2.1), including initialization, discovery, GET and DELETE. Fail closed if unconfigured. Return 401 with a Bearer challenge for missing or wrong credentials. Keep secrets out of URLs, prompts and logs. Any holder gets the whole bank. Rotation disconnects everyone. Give a provider the secret only with the owner's consent.

This custom scheme keeps setup small. Add [MCP OAuth discovery and authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) with an owner-only access policy if native ChatGPT becomes required. Never enable anonymous access as a fallback.

## Documented options

| Surface | Requirements and limits |
| --- | --- |
| [ChatGPT web](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) | Full custom MCP on Business for admins or owners and Enterprise/Edu with appropriate permissions. [Streaming HTTP or SSE](https://developers.openai.com/api/docs/guides/custom-mcp-server) with OAuth for protected tools. No documented static Bearer field. |
| [Claude personal connector](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) | Free allows one custom connector. Paid plans also qualify. Choose API key sent as Bearer. OAuth is available. [Anthropic recommends Streamable HTTP](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy). Claude connects from its cloud. Avoid shared workspace keys because all connector users inherit access. |
| [Grok Bot](https://docs.grok.com/grok-bot/mcp) | [Premium, Super or Ultra](https://docs.grok.com/x-subscription/pricing). Streamable HTTP or legacy SSE, static Bearer headers or OAuth. |
| [Grok chat](https://docs.grok.com/grok/connectors) | Connectors available to all users with admin provisioning on Business and Enterprise. Custom MCP needs an internet-reachable URL. The guide leaves custom transport and credential formats unspecified. |
| [xAI API for a custom bot](https://docs.grok.com/developers/tools/remote-mcp) | [API key and credits](https://docs.grok.com/developers/quickstart). Streaming HTTP or SSE with `authorization` or `headers`. Verify Bearer formatting. No `require_approval` support, so gate writes in the bot. |
| [OpenAI Responses](https://developers.openai.com/api/docs/guides/tools-connectors-mcp/) | API access and compatible model. Streamable HTTP or SSE with [custom headers or an OAuth token](https://github.com/openai/openai-python/blob/main/src/openai/types/responses/tool_param.py). |
| [Claude Messages](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector) | API access. Public Streamable HTTP or SSE with `authorization_token` documented for OAuth Bearer tokens. Test static credentials separately. |

## Evidence required

The [integration suite](../../tests/bank.test.mjs) uses the [pinned TypeScript MCP SDK](../../tests/package.json). Supply the Bearer header in each of two independent sessions. No model account is needed.

1. Initialize both, compare tool lists and run the handoff above on an isolated deployment. Require two exact IDs and two exact texts.
2. Replace the application on the same volume and reinitialize both clients. At and after expiration require only the permanent result and no direct access to the expired ID.
3. Repeat with missing, wrong and rotated-out tokens, including requests with a valid session ID. Require zero successful calls and zero marker or credential leaks in logs and health responses.
4. For each advertised integration repeat with that client. Record date, revision, version, region, account tier, transport and pass counts. API results cannot certify a chat app.
