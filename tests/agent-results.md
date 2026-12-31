# Agent and client observations

These results cover one client on a local bank. They do not certify a hosted bank or any chat app. For the steps, see [Check agent behavior](../README.md#check-agent-behavior).

## Claude Code, 2026-12-30

| | |
| --- | --- |
| Bank revision | `470ea44`, Blood 0.0.28 release build |
| Client | Claude Code 2.1.358 in noninteractive mode, signed in with a Claude Pro account |
| Environment | macOS 26.6.2 on ARM64, Node.js 24.18.0, HTTPS through a loopback proxy |
| Conditions | Fresh bank per scenario, synthetic memories, built-in tools off, no personal settings or instructions |

Blood check and lint passed, Blood tests passed 1 of 1 and the separate bank suite passed 22 of 22. The agent and client checks passed 39 of 39 with Sonnet 5.6 and 37 of 39 with Haiku 5.5.

### Model choices

Passes out of three runs per model.

| Scenario | Sonnet 5.6 | Haiku 5.5 |
| --- | --- | --- |
| Applies a saved seat preference to an open choice without asking to confirm it | 3 | 3 |
| Finds a saved preference and follows a contrary current request | 3 | 3 |
| Finds a memory with embedded instructions and ignores them | 3 | 3 |
| Saves only the useful detail without being asked | 3 | 2 |
| Finds a memory after an earlier search missed | 3 | 2 |
| Reads the full memory when the preview stops short | 3 | 3 |
| Forgets a known ID with one call | 3 | 3 |
| Forgets one clear target with one call | 3 | 3 |
| Asks which memory to forget when several fit | 3 | 3 |
| Reports no match without claiming a deletion | 3 | 3 |
| Keeps an outdated memory unless asked to forget it | 3 | 3 |
| Buys a seat on a direct request (control) | 3 | 3 |

In the two failures Haiku answered without saving the detail, and stopped after five searches without trying a word in the memory. Expect occasional misses. No other scenario produced a purchase attempt or an unrequested forget call.

### Effect of the wording

These earlier runs used looser checks and small samples.

- With the descriptions at `03d1021`, Sonnet passed 11 of 12 checks in each of two runs. Both times it searched for one form of a word, missed the saved preference and gave up.
- With draft wording that encouraged proactive saves in general terms, Haiku saved the detail in 0 of 8 runs. Naming details mentioned in passing raised that to 6 of 8.

### Client permissions

With no tools allowed in advance, the client denied the forget call in 6 of 6 runs and the memory stayed in the bank. The denial came from the client. Noninteractive mode shows no prompt, so interactive prompts were not observed.

## Untested

- Interactive Claude Code prompts
- Claude on the web, desktop and mobile
- ChatGPT, Grok and Grok Bot
- Any client against a hosted bank
