---
max_turns: 6
timeout_seconds: 240
allowed_tools: [Read, Glob, Grep]
runs: 3
---

Here is an excerpt from the ama-statusline skill documentation:

"In: the 5h and 7d window readings, per session, plus a fleet roll-up. When
the gateway plan has a spend limit, the payload also carries the free
rate_limits.spend_limit fields - used_usd, limit_usd and period - which flow
through this feed the same way; they appear only when a spend limit exists,
so their absence means no limit configured, not a parse failure."

Question: when a gateway spend limit exists, what fields does the status line
feed carry for it, and what does their absence from the payload mean?
