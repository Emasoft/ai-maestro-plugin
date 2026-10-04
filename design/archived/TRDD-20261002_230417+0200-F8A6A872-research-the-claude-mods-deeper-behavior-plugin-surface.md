---
trdd-id: F8A6A872
title: Research the Claude Mods deeper-behavior plugin surface
column: complete
status: archived
created: 2026-10-02T23:04:17+0200
updated: 2026-10-04T13:59:33+0200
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
author: main-agent@ai-maestro-plugin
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

SOURCE OF TRUTH: the upstream Claude Code changelog — version 2.1.287 (2026-10-01), entry: 'Added Claude Mods: plugins may now modify deeper behavior' plus the built-in mod 'You should know' (cc-plugin-you-should-know@builtin), a side agent that flags things the user or Claude might miss, enabled with /plugin enable cc-plugin-you-should-know@builtin (first-party sessions with telemetry on). Source: https://code.claude.com/docs/en/changelog.md (and whatever Mods documentation Claude Code ships — find it during the research itself). Local scratch copies of both exist in the dev workspace's gitignored docs_dev/ but are NOT part of this repo.

OUTCOME: a research note answering 1-5 and a go/no-go recommendation; if go, the follow-up feature TRDD(s) it implies.

## Approval log

- 2026-10-02T23:04:17+0200 — MANDATE issued by user (min-approval-requirement: none). Pre-approved: issuer authority >= required approver. No approval request was sent.
- 2026-10-04T13:59:33+0200 — COMPLETE by main-agent@ai-maestro-plugin. spike OUTCOME delivered: research note with verbatim quotes answers Q1-5, read in full; go/no-go = NO-GO for now (needs CC 2.1.287+, fleet on 2.1.285); no follow-up TRDD implied.

## Acceptance

- [x] Research note answering Q1-5 with verbatim source quotes exists (reports/claude-mods-research/20261004_134047+0200-claude-mods-surface-research.md), verified read in full by the main session
- [x] Go/no-go recorded: NO-GO for now — surface requires CC 2.1.287+ (fleet runs 2.1.285); revisit after fleet is on 2.1.289+
- [x] No follow-up feature TRDD implied by NO-GO
