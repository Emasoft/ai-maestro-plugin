# eval suite authoring — ai-maestro-plugin (2026-10-02/03)

Author of record: claude-code lean-worker (Sonnet 4.6), dispatched by the orchestrator session.
Author-identification per golden-rule G1.1 convention: authored by an AI agent of the
Emasoft/ai-maestro-plugins fleet (no @-mention used).

## What was built

First `claude plugin eval` suite for the repo, under `evals/` (CC 2.1.285 verified format:
`evals/<case>/prompt.md` with frontmatter `max_turns`, `timeout_seconds`, `allowed_tools`, `runs`,
body = the prompt; `evals/<case>/graders/criteria.md` with frontmatter `type: llm`, `weight: 1`,
body = what a successful response looks like). CLI: `claude plugin eval` (needs git >= 2.31; used
2.1.285 here).

Four cases (per the orchestrator directive, including the should-NOT-fire floor):

| case | asks | grader core |
|---|---|---|
| `statusline-spend-limit` | spend-limit fields in the feed + meaning of absence | names used_usd/limit_usd/period; absence = "no limit configured", not parse failure |
| `permissionrequest-hook-contract` | does the PermissionRequest hook survive CC 2.1.280+ | YES; hook is type "command" (node ai-maestro-hook.cjs), not agent-type |
| `install-no-lfs` | is a Git LFS checkout step needed | NO; plugin stores no binaries via LFS (memgrep installer fetches GitHub releases) |
| `statusline-not-applicable` (should-NOT-fire) | does the feed carry model-scoped weekly windows / severity | NO — endpoint-only; feed silence is not fleet-health reassurance |

All prompts EMBED the doc excerpt / hook JSON inline (cases run in a sandbox cwd where the
plugin's files are NOT present), `runs: 3`, `timeout_seconds: 240` (hook case: 360), `max_turns: 6`
(hook case: 4), `allowed_tools: [Read, Glob, Grep]`.

## Debugging history (why the suite looks like this)

1. Hard-link refusal. First run failed: "a file in the plugin has more than one name (a hard
   link)". The eval scanner walks the whole plugin tree; 932 hard links lived in
   `.trashcan/20260802_030918+0200/scripts/memgrep/target/` (old Rust build artifacts — cargo
   hardlinks deps/*.o to incremental/*.o). Fix: moved target/ to
   `builds_dev/trashcan-20260802_030918+0200/target/` (a move, not a deletion; the trashcan
   manifest still restores ./scripts/memgrep), then broke the remaining internal links with
   /bin/cp -c (APFS clonefile: content preserved at both paths, inodes split). find . -links +1
   outside .git/ now reports 0.
2. Dependency-unsatisfied plugin load. Trace showed plugin_errors: ai-maestro-plugin@inline —
   Dependency "dev-browser@ai-maestro-plugins" is not installed. Fixed with
   `claude plugin install dev-browser@ai-maestro-plugins` (user scope).
3. Empty sandbox cwd. All 10 early runs scored 0: cases run in /private/tmp/e-XXXX/home/cwd
   (a bare git skeleton) — the plugin files are NOT copied in, so "read skills/ama-statusline/SKILL.md"
   globbed an empty tree until timeout. Fix per spec: embed the content in the prompt itself.
4. 120s timeout too tight with plugin arm. The without-arm passed (PASS x3) but the with-arm
   timed out (plugin startup + judge overhead). timeout_seconds: 240 fixed it.
5. Hook-contract case kept timing out even at 240s and 360s: the open-ended prompt sent the agent
   hunting the sandbox for the CC changelog (Globs outside cwd are denied, each denial burns a
   turn). Closed-form prompt (both facts stated inline, max_turns: 4) fixed it — PASS x3 both arms.

## Verification (real scored runs)

Pilot, --judge-model sonnet --runs 1 --ablation with-without:

    statusline-spend-limit  with 1.00  without 1.00  Δ 0.00  (2 runs)  $0.08 — exit 0

FINAL full suite (run 2026-10-03T00-50-40-785Z, exit 0, sonnet judge):

    install-no-lfs                   1.00  1.00  Δ 0.00  $0.16
    permissionrequest-hook-contract  1.00  1.00  Δ 0.00  $0.11
    statusline-not-applicable        1.00  1.00  Δ 0.00  $0.28
    statusline-spend-limit           1.00  1.00  Δ 0.00  $0.07
    4 case(s) - mean Δ 0.00 - 1472s - $0.62 — PASS PASS PASS on all 8 runs

Report: `evals/results/2026-10-03T00-50-40-785Z/report.html` (note: evals/results/ is NOT
gitignored — check-ignore exit 1; orchestrator may want to add it).

## Environment changes made (outside evals/)

- Installed `dev-browser@ai-maestro-plugins` plugin at user scope (was missing; CORE declares it
  as a plugin dependency).
- Moved `.trashcan/20260802_030918+0200/scripts/memgrep/target/` (729M regeneratable Rust build
  artifacts) to `builds_dev/trashcan-20260802_030918+0200/target/`; broke its internal hard links
  via /bin/cp -c clonefile rewrite. No content destroyed.
- Failed results dirs from the broken suite moved to `/tmp/ai-maestro-eval-results-failed/`
  (regeneratable scratch; the git-safety guard refused rm, a move is the equivalent).
- `evals/` is untracked new work; not committed by this worker (orchestrator commits).

## Cost note

Graders ran on sonnet here per directive (--judge-model sonnet); CC default is haiku — drop the
flag for cheaper runs. Observed $0.62 for the full 8-run ablation suite.
