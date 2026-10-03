---
max_turns: 6
timeout_seconds: 240
allowed_tools: [Read, Glob, Grep]
runs: 3
---

Here is an excerpt from the ama-statusline skill documentation:

"In: the 5h and 7d window readings, per session, plus a fleet roll-up.

Not in - and do not expect them here: the model-scoped weekly windows,
severity, and is_active. Those remain endpoint-only. Reading their absence
as the fleet is fine is the mistake this section exists to prevent: the feed
is silent about them, not reassuring about them."

Question: does the status line feed carry the model-scoped weekly window
readings and the severity field? If not, where do those live and what does
that mean for judging fleet health from this feed alone?
