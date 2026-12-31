# Bloodbank

Bloodbank lets one person share selected context across their agents.

## Language

**Bank**

One person's private collection of **memories**. All authorized **agents** have the same permissions across the entire collection.

**Agent**

An assistant the owner has connected to a **bank** to save and recall **memories**.

**Memory**

A piece of context an **agent** saves on its own initiative or at the owner’s request. Each save creates a separate, immutable **memory** that any authorized **agent** can recall while it remains available.

**Forgetting**

Explicit removal of a **memory** from the **bank** by its identifier. Forgetting one **memory** leaves other **memories** unchanged, even when they describe the same thing.

**Keyword search**

A way to find available **memories** by their saved text. The **agent** chooses the search terms and decides which **matches** are relevant.

**Match**

An available **memory** whose text contains every term in a **keyword search** as a whole word, regardless of capitalization or word order.

**Lifetime**

An optional duration that starts when a **memory** is saved and lasts a positive whole number of minutes, hours or 24-hour days. Without a **lifetime**, the **memory** stays available until explicitly removed.

**Expiration**

The fixed instant when the **lifetime** ends and the **bank** stops returning a **memory**, even to **agents** that know its identifier. Recall never extends the **lifetime**, and **expiration** cannot revoke copies already retrieved.
