---
trdd-id: G0A2XIWP
title: Retire the ignored CPV audit-consent file and in-code consent sentence (issue 90)
column: blocked
status: tasked
created: 2027-01-01T18:20:27+0100
updated: 2027-01-01T21:11:27+0100
current-owner: main-agent@ai-maestro-plugin
created-by: main-agent@ai-maestro-plugin
task-type: bugfix
min-approval-requirement: none
scope: project
project-id: ai-maestro-plugin
assignee: main-agent@ai-maestro-plugin
mandate: true
mandated-by: none
approved: true
approval-judge: main-agent@ai-maestro-plugin
approval-datetime: 2027-01-01T18:20:27+0100
blocked-by: [gh:Emasoft/claude-plugins-validation#416]
pre-block-column: todo
unblock-when: issue:Emasoft/claude-plugins-validation#416 closed
blocker-probe: gh issue view 416 --repo Emasoft/claude-plugins-validation --json state -q .state
blocker-holds-if: match:OPEN
blocker-probe-canary: match:OPEN|CLOSED
---

# Retire the ignored CPV audit-consent file and in-code consent sentence (issue 90)

READ THE STATE SECTION AT THE END OF THIS CARD FIRST: it supersedes the measurements and the plan below. GitHub issue Emasoft/ai-maestro-plugin#90: CPV stopped reading .cpv-audit-consent.json and in-document consent sentences in v5.33.0.

## Measured 2027-01-01
- CPV v5.39.8 --strict on this repo: SUMMARY CRITICAL=0 MAJOR=5 MINOR=2 NIT=10 WARNING=51, exit 2 (log reports_dev/cpv/20270101-cpv-5.39.8-strict.log, summary lines 121-126 and 1208).
- The four lines the consent file covers now block --strict as NIT (log lines 135-138): skills/team-governance/references/GOVERNANCE-RULES.md:1337 (R22.4), :1674 (R42.1), :1680 (R42.7), :1681 (R42.8). All four are prohibition rows of the verbatim governance mirror, which PRRD S3.1 forbids rewording here. Filed as a false positive: Emasoft/claude-plugins-validation#416.
- scripts/directory-guard.cjs is not named anywhere in the v5.39.8 log.
- scripts/publish.py, .github/workflows/ci.yml and release.yml pin CPV v5.4.0 on main (the wip branch named in STATE pins v5.39.8). Measured 2027-01-01: v5.4.0 no longer runs at all; both a run on HEAD and a run on a clone without the consent file stop at CPV's own 'integrity manifest mismatch' check (3460 files) with exit 2 (reports_dev/cpv/20270101-cpv-5.4.0-*.log). So the current release gate cannot pass, the only way past it is the PLUGIN_SKIP_GITHUB_INTEGRITY bypass (forbidden), and whether v5.4.0 still needs the consent file is unmeasurable. An earlier version of this line said deleting the consent file would fail the gate; that was never measured.

## Plan (after the blocker clears)
1. Re-run CPV --strict at the release that fixes #416 and confirm the four governance rows no longer fire.
2. Move the CPV pin in publish.py, ci.yml and release.yml to that release; fix or report every other strict finding it raises (the 5 MAJOR, 2 MINOR and other NIT rows are separate work).
3. Delete .cpv-audit-consent.json and the consent-sentinel comment above interpreterInvocationRegex in scripts/directory-guard.cjs.
4. Close issue 90.

## Acceptance
- [ ] CPV --strict at the new pin reports no finding on the four governance rows
- [ ] CPV pin moved in publish.py, ci.yml and release.yml
- [ ] .cpv-audit-consent.json and the directory-guard consent comment removed
- [ ] issue 90 closed with the commit

## Approval log

- 2027-01-01T18:20:27+0100 — MANDATE issued by main-agent@ai-maestro-plugin (min-approval-requirement: none). Pre-approved: issuer authority >= required approver. No approval request was sent.

## STATE 2027-01-01 (authoritative, supersedes the v5.4.0 pin line above)

- RESUME FROM branch wip/pipeline-cpv-5.39.8, not main: it has every commit made since release 3.2.6. main on GitHub is still 3.2.6.
- DONE on that branch, UNTESTED: CPV pin moved to v5.39.8 in publish.py, ci.yml and release.yml; gitleaks and bandit gates added to publish.py (97990b9); two SKILL.md contents lists and three test files adjusted (28ef348). The full test suite and CPV --strict have not been run on it.
- REMAINING strict findings from the run before those edits (list: branch dev-archive, reports_dev/cpv/20270101-cpv-5.39.8-findings.md): the 4 governance rows (claude-plugins-validation#416) plus 8 in design/ and project memory, 2 of them MAJOR: SHELL_EXEC in archived TRDD-4b298890 line 45 and a broken link in archived TRDD-9f10ed97. The raw logs cited above are not saved in git.
- NEXT: rerun the tests and CPV --strict on the branch, fix or report what is left (never suppress or bypass), then bring wip/pipeline-cpv-5.39.8 into main (fast-forward: git checkout main, git merge --ff-only origin/wip/pipeline-cpv-5.39.8), and only then run scripts/publish.py from main. A fresh clone's main is still release 3.2.6 with the old v5.4.0 pin, so publishing from it without this step fails and leaves out all the new work. GitHub requires a pull request and 5 checks on main; the Emasoft admin account can bypass that, which the direct push in publish.py relies on.
- OTHER BRANCHES: dev-archive (redacted notes, own history, kept off main so it is not installed with the plugin), backup/stash-0 to backup/stash-10-dropped-20260808 (old work, not for merging), sync/main-20270101 (the same work before the pipeline edits).
- OTHER OPEN WORK: issues 58, 60, 63, 75, 81, 91; nine Dependabot pull requests; TRDD-202CCFA2 is unblocked (janitor#310 is closed); TRDD-8N2HRW9X waits for the owner decision on the Python pillar scripts.
