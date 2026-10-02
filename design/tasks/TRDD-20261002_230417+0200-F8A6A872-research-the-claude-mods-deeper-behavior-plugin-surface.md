---
trdd-id: F8A6A872
title: Research the Claude Mods deeper-behavior plugin surface
column: backburner
status: tasked
created: 2026-10-02T23:04:17+0200
updated: 2026-10-02T23:04:17+0200
current-owner: user
created-by: user
task-type: spike
min-approval-requirement: none
scope: project
project-id: ai-maestro-plugin
assignee: user
mandate: true
mandated-by: none
approved: true
approval-judge: user
approval-datetime: 2026-10-02T23:04:17+0200
---

# Research the Claude Mods deeper-behavior plugin surface

CC 2.1.287 (2026-10-01) introduced Claude Mods: plugins may now modify deeper behavior. The built-in example is the 'You should know' mod (cc-plugin-you-should-know@builtin), a side agent that watches the user's back and flags things they or Claude might miss.

This plugin's fleet-watchdog role (ai-maestro sessions monitoring each other, drift detection, guardian-style alarms) maps naturally onto that surface.

RESEARCH QUESTIONS (no code until these are answered):
1. What can a Mod register that a plugin could not before? (watchers, side-agents, deeper-behavior hooks — find the docs/surface)
2. How does a Mod ship — same plugin.json, new manifest key, separate package?
3. Permissions model: what does enabling a Mod grant, and what does the enable flow look like (/plugin enable)?
4. Compatibility: does a Mod work for non-first-party plugins, or is the surface still first-party-gated (the built-in ships 'for first-party sessions with telemetry on')?
5. Candidate mapping: which of this plugin's janitor-adjacent roles (fleet-watchdog, AMP notifications, directory guard) would become Mods, and what would each gain?

SOURCE OF TRUTH: the 2.1.287 changelog entry and whatever docs page Claude Code ships for Mods; changelog slice at docs_dev/cc-changelog-2026-09-02_to_10-02.md line 2. Alignment scan report: docs_dev/cc-alignment-scan-report.md row '2'.

OUTCOME: a research note answering 1-5 and a go/no-go recommendation; if go, the follow-up feature TRDD(s) it implies.

## Approval log

- 2026-10-02T23:04:17+0200 — MANDATE issued by user (min-approval-requirement: none). Pre-approved: issuer authority >= required approver. No approval request was sent.
