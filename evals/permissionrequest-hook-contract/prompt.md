---
max_turns: 4
timeout_seconds: 360
allowed_tools: [Read, Glob, Grep]
runs: 3
---

Answer directly from the facts below. No external lookup is possible or needed.

Fact 1: Claude Code 2.1.280+ stopped running agent-type PermissionRequest hooks.

Fact 2: A plugin registers its PermissionRequest hook in hooks.json as:

"PermissionRequest": [
  {
    "hooks": [
      {
        "type": "command",
        "command": "node",
        "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/ai-maestro-hook.cjs"],
        "timeout": 5
      }
    ]
  }
]

Question: does the hook in Fact 2 still run under Claude Code 2.1.280+,
and why?
