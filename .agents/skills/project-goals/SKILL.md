---
name: project-goals
description: Define acceptance tests, evaluate a proposal or judge release readiness for Bloodbank's memory tools, privacy, persistence, MCP interoperability and deployment.
---

# Project goals

The owner should be able to tell one agent something once and have another agent find the exact memory while it is valid. Measure this from outside the server. The checks below are targets. Record which ones actually ran.

## Release scenario

Start with an empty private bank and two independent authenticated sessions. Two instances of one MCP client suffice. Have A save a unique durable marker and a different short-lived marker. Give B only a search term. B must find both IDs and fetch the original text. Replace the application using the same storage. Once the deadline passes, B must still find and fetch the durable marker and must fail to find or fetch the expired one. Repeat the reads with invalid credentials.

## What to measure

| Area | Passing evidence |
| --- | --- |
| Handoff | Both sessions discover the same tools. Every acknowledged live test write is readable from the other session with the same ID and content. |
| Search | For a fixture with matches, distractors, ties and expired rows, compare the exact ordered IDs with the expected list. Check limits after filtering, empty results and repeated runs. |
| Expiration | With a controlled clock, a memory is visible just before its deadline and invisible at and after it. Test both read paths before cleanup and after restart. No permanent control memory disappears. |
| Privacy | Zero successful unauthorized tool calls. Zero token or synthetic content markers in logs or health responses. An independent fresh deployment cannot see the first bank. |
| Durability | All acknowledged permanent fixtures survive process and container replacement on the same volume and a tested backup restore. A failed write never reports success. |
| Installation | Follow the public instructions in a clean environment. Record required inputs, time to first successful handoff, and any undocumented steps. Require zero undocumented steps for each advertised route. |

For a change, select the rows it can affect and rerun the release scenario for changes spanning subsystems. Report the revision, client and version, environment, checks passed out of checks run, and remaining gaps. Track timings with corpus size and hardware when relevant. Set performance budgets from measured user needs.

A passing server test cannot certify a particular vendor's chat app. Maintain a separate dated result for each integration advertised as tested. Apply [design principles](../design-principles/SKILL.md) when goals conflict.
