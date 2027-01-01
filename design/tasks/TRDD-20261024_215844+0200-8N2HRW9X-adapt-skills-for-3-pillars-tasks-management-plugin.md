---
trdd-id: 8N2HRW9X
title: Adapt skills for 3-pillars-tasks-management plugin
column: blocked
status: tasked
created: 2026-10-24T21:58:44+0200
updated: 2027-01-01T18:13:38+0100
current-owner: user
created-by: user
task-type: feature
min-approval-requirement: none
scope: project
project-id: ai-maestro-plugin
assignee: user
mandate: true
mandated-by: none
approved: true
approval-judge: user
approval-datetime: 2026-10-24T21:58:44+0200
blocked-by: [decision:python-scripts-fate]
pre-block-column: todo
unblock-when: [decision:python-scripts-fate]
release-via: none
---

# Adapt skills for 3-pillars-tasks-management plugin

Track the planned adaptations to ai-maestro-plugin skills for the extracted 3-pillars-tasks-management plugin. This card records scope, blockers, and acceptance criteria only; it does not authorize or perform implementation while either blocker remains open.

## Approval log

- 2026-10-24T21:58:44+0200 — MANDATE issued by user (min-approval-requirement: none). Pre-approved: issuer authority >= required approver. No approval request was sent.

## Scope

No change: ama-unblock, ama-panel, ama-portfolio, ama-session, agent-repo-workflow, ai-maestro-agents-management, mcp-discovery, memory-search.
Harness-only: ama-trdd-server and team-kanban; retain only the approval portions of ama-trdd-write, ama-proposal-approvals, and team-governance.
Python-script dependents awaiting the owner's decision: ama-trdd-find, ama-trdd-update, ama-trdd-transition, ama-kanban-render, ama-prrd-get, ama-prrd-find, ama-prrd-edit, and ama-prrd-propose. ama-trdd-find and ama-trdd-transition already name trddgrep; at most add a path note.
Add a plugin dependency only after publication, pinned to a version tag shaped 3-pillars-tasks-management--v<version>.

## Blockers

1. RESOLVED 2027-01-01: the 3-pillars-tasks-management plugin is published. Emasoft/3-pillars-tasks-management has GitHub releases v0.2.2 to v0.5.0 (gh release list), tags shaped 3-pillars-tasks-management--v0.2.2 to --v0.5.0 (git ls-remote --tags), and the emasoft-plugins marketplace lists it at version 0.5.0. It is NOT listed in the ai-maestro-plugins marketplace. Per the Claude Code docs (Plugin dependencies, 'Depend on a plugin from another marketplace'), the dependency step must add emasoft-plugins to allowCrossMarketplaceDependenciesOn in the ai-maestro-plugins marketplace.json; without it a plugin.json dependency is skipped at install and this plugin then fails to load.
2. The owner has not decided the fate of the existing Python scripts in ai-maestro-plugin; dependent skill edits must wait for that decision.

## Acceptance criteria

After both blockers are resolved, adapt only the listed skill categories according to the recorded scope; do not implement those adaptations as part of this card.
Record the owner's Python-script decision before editing any Python-script-dependent skills.
Once the extracted plugin is published, declare the dependency using a version-pinned 3-pillars-tasks-management--v<version> tag.
Validate all resulting skill and dependency changes, and keep the no-change and harness-only skills unchanged outside their stated scope.
