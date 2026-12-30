---
name: empirical-research
description: Test a new Bloodbank request or disputed design claim against the project's principles and measurable goals using reproducible evidence.
---

# Empirical research

Read [design principles](../design-principles/SKILL.md) and [project goals](../project-goals/SKILL.md). Pick the affected user outcome and a failure the proposed change could introduce.

1. **State a falsifiable claim.** Name the baseline, alternative, success threshold and disqualifying regression before testing. For example, a search change should find a previously missed handoff while keeping expired matches out of every result.
2. **Check what exists.** Inspect the current revision, tests and decision record. For external claims consult the owning project's versioned docs or source. Record dates, versions, client surface and any account or region limits. A product name alone is insufficient.
3. **Run the smallest discriminating check.** Use an isolated bank, synthetic unique markers and a controlled clock where relevant. Hold the corpus, configuration and queries fixed across alternatives. Include a positive control and a failure case. Follow [AGENTS.md](../../../AGENTS.md) for Blood changes. Avoid production memories, paid deployments and publishing from research alone.
4. **Report observations separately from inference.** Give the command or steps, environment, expected and actual outcomes, counts with denominators, and links to the relevant sources. Redact credentials and memory text. For timing claims include sample size and spread. If blocked, identify the missing evidence and the smallest next test. Mark the claim unverified.
5. **Make a recommendation.** Identify the principle and goal affected, trade-offs, and what evidence would reverse the recommendation. Preserve contrary findings. Attach the result to the requested artifact or return it in the reply.

For a client claim, try saving a synthetic marker in one authenticated client and finding it in a second, then repeat after expiry. A successful handshake establishes connectivity only. For a storage claim, replace the process with the same persistent data and repeat the read.
