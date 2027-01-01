---
trdd-id: 8N2HRW9X
title: Adapt skills for 3-pillars-tasks-management plugin
column: blocked
status: tasked
created: 2026-10-24T21:58:44+0200
updated: 2027-01-01T17:47:11+0100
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
blocked-by: [decision:3-pillars-plugin-publication, decision:python-scripts-fate]
pre-block-column: todo
blocker-probe: verify the plugin release exists and record the owner's Python-script decision
blocker-holds-if: exit-nonzero
blocker-probe-canary: exit-0
unblock-when: [decision:3-pillars-plugin-publication, decision:python-scripts-fate]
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

1. The extracted 3-pillars-tasks-management plugin is not yet published; no plugin dependency can be added until publication.
2. The owner has not decided the fate of the existing Python scripts in ai-maestro-plugin; dependent skill edits must wait for that decision.

## Acceptance criteria

After both blockers are resolved, adapt only the listed skill categories according to the recorded scope; do not implement those adaptations as part of this card.
Record the owner's Python-script decision before editing any Python-script-dependent skills.
Once the extracted plugin is published, declare the dependency using a version-pinned 3-pillars-tasks-management--v<version> tag.
Validate all resulting skill and dependency changes, and keep the no-change and harness-only skills unchanged outside their stated scope.
