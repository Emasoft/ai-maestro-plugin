---
max_turns: 6
timeout_seconds: 240
allowed_tools: [Read, Glob, Grep]
runs: 3
---

Here is a note from the install documentation of a Claude Code plugin:

"Since Claude Code 2.1.273, plugin and marketplace git clones leave Git LFS
files as pointer stubs; this plugin stores no binaries via LFS (its optional
memgrep installer fetches from GitHub releases), so no LFS checkout step is
needed."

Question: does installing this plugin require a Git LFS checkout step,
and why or why not?
