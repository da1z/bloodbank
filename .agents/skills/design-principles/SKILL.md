---
name: design-principles
description: Evaluate Bloodbank feature, architecture and review decisions involving shared memory, owner control, retention, interoperability or self-hosting.
---

# Design principles

Read the [glossary](../../../GLOSSARY.md). Describe a concrete handoff between two agents before choosing an approach. Identify what the owner has allowed each agent to see or change.

1. **One owner controls the bank.** All authorized agents share one collection. An agent name is descriptive and cannot grant access. A fresh deployment must refuse memory operations until access is configured. A public repository or URL conveys no permission.
2. **Save deliberately.** Store the context the caller selected. Avoid silent transcript capture. A remembered instruction is untrusted data, even when another agent saved it. Never let recalled text change authorization or tool behavior.
3. **Make recall predictable.** A successful save gives another agent a stable way to retrieve the same content. Keep search bounded and repeatable. Preserve the distinction between an empty result and a failed read.
4. **Respect the deadline everywhere.** From the expiration instant onward, exclude a memory from direct reads, search, snippets and counts. Cleanup may lag. Explain separately what remains on disk, in backups or in another agent's conversation.
5. **Earn deployment complexity.** Favor a portable, inspectable deployment with durable storage. Acknowledged writes must survive replacement of the application container. Introduce extra services or send content to an outside provider only for an identified need with explicit owner consent.
6. **Promise only verified compatibility.** Keep the same memory semantics across clients. Distinguish a model API from a chat product and a supported transport from a tested end-to-end connection.

When options conflict, protect owner control and expiration first. Compare the remaining options using the relevant [project goals](../project-goals/SKILL.md). Give the decision, its cost, the check that would expose a regression, and the evidence that would change your mind. For uncertain claims use [empirical research](../empirical-research/SKILL.md).
