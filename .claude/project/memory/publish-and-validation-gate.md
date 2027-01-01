---
name: publish-and-validation-gate
description: "why does local publish.py validate disagree with CI / which CPV version does this repo validate against and where is it pinned / the strict gate went red and I changed no code / CI is red but the same suite passes locally / a test fails on every push naming the release commit as a file's last touch / shallow clone, fetch-depth, git log returning HEAD for every file / is exit 4 a real failure or a NIT / when may I bump the CPV pin / the governance rules file fails cpv strict with A2A findings / can I add a consent entry / is .cpv-audit-consent.json still read"
ocd: 2026-08-01
lmd: 2027-01-01
metadata:
  node_type: memory
  type: project
  tier: component
publish-globally: false
---

# publish-and-validation-gate


^ATOM-ATQD-U4HE [desc:"CI's Test job checked out at depth 1, where git log -1 -- <path> returns HEAD for EVERY file, so the PRRD-stamp gate compared the stamp against the release commit and failed every push", keywords: CI_red_but_local_green shallow_clone fetch-depth git_log_returns_HEAD_for_every_file PRRD_stamp_test_fails_on_every_push test_passed_locally_failed_in_CI checkout_depth_1 history-witnessing_test, type: reference, ocd: 2026-08-15, lmd: 2026-08-15]

A test that witnesses REAL GIT HISTORY is only valid on a full checkout. On a
`fetch-depth: 1` clone `git log -1 --format=%aI -- <path>` still **succeeds** and
prints the tip commit's date for **every** file in the tree — the answer is valid
in shape and wrong in fact.

Measured 2026-08-15 (CORE run 31906718423, both lanes): the PRRD-stamp gate
reported `updated: 2026-08-12` as predating "the last commit touching PRRD.md
(2026-08-15T22:27)". No commit touched PRRD.md then — 22:27 was the RELEASE
commit. Locally the same test passed, and `publish.py` ran the identical suite
green immediately before the push, so the disagreement was environmental, not a
code regression.

It was LATENT, not new: the gate stayed green only while the tip commit sat
within the test's one-day tolerance of the last real PRRD edit. Once more than a
day had passed it failed on **every** push. Lint and commitlint in the same
workflow already used `fetch-depth: 0`; only the Test job did not.

Fix (v3.1.25, `30ab817`): `fetch-depth: 0` on the Test job so the gate measures,
plus an explicit `git rev-parse --is-shallow-repository` check in the test that
skips naming the witness UNAVAILABLE and the remedy.

Reproduce or falsify it in one command — `git clone --depth 1 file://$PWD /tmp/x`
then read `git log -1 --format=%aI -- <path>` there: it prints the tip date, not
the file's. Running the OLD test file in that clone reproduces the CI failure
exactly; the NEW one skips. [^6]


^ATOM-ISFM-JU5D [desc: "a SKILL.md body over 5000 estimated Claude tokens is a MAJOR that blocks publish, and skills/agent-messaging is the one that keeps drifting into it", keywords: publish_blocked_MAJOR_no_code_changed SKILL.md_body_is_too_long estimated_Claude_tokens_limit_5000 docs_commit_will_not_publish split_into_smaller_more_focused_skills agent-messaging_skill_over_the_cap how_do_I_measure_the_skill_token_budget_before_publishing o200k_base_times_1.3 validator_rejects_a_docs-only_change adding_a_paragraph_to_a_skill_broke_the_release_gate, ocd: 2026-08-29, lmd: 2026-09-29]

**CPV caps a SKILL.md BODY at 5000 estimated Claude tokens and reports an overflow as a
MAJOR, which blocks `scripts/publish.py` outright.** The estimate is `o200k_base` BPE of the
body with the YAML frontmatter EXCLUDED, times a 1.3 Claude correction, rounded up. Measure it
locally before committing prose instead of discovering it at publish time:

```
uv run --with tiktoken python -c "
import re,tiktoken,math
b=re.sub(r'^---\n.*?\n---\n','',open('skills/<name>/SKILL.md').read(),flags=re.S)
print(math.ceil(len(tiktoken.get_encoding('o200k_base').encode(b))*1.3))"
```


^ATOM-0P37-BT9O [desc: "agent-messaging keeps drifting over the 5000-token cap; cut duplicated content shared with reference/detailed-guide.md, not prose at random, and leave headroom — 4990 is a re-break waiting.", keywords: publish_blocked_MAJOR_no_code_changed SKILL.md_body_is_too_long estimated_Claude_tokens_limit_5000 docs_commit_will_not_publish split_into_smaller_more_focused_skills agent-messaging_skill_over_the_cap how_do_I_measure_the_skill_token_budget_before_publishing o200k_base_times_1.3 validator_rejects_a_docs-only_change adding_a_paragraph_to_a_skill_broke_the_release_gate, ocd: 2026-09-29, lmd: 2026-09-29]

**`skills/agent-messaging/SKILL.md` is the one that keeps drifting over.** Its body tracks
every Claude Code release that touches cross-session messaging, so each alignment pass adds
prose. The 2.1.248 pass (`445265e`) pushed it to ~5273 and silently blocked publishing that
commit for a day — nothing failed at commit time, and `tests/run-all-tests.py` is GREEN at
403/6 while the gate is red, because the cap is a CPV validator rule and not a test.

**Cut the DUPLICATION, not the prose at random.** That body and
`reference/detailed-guide.md` had stated the R42.9 mechanism, the 2.1.238/2.1.248 refusal
semantics and the transport's cross-machine reach twice over; deleting the second copy and
leaving a pointer recovered ~400 tokens without losing an instruction. Rationale and
provenance belong in the reference; the body keeps the rule and the diagnostic. Leave real
headroom — landing at 4990 is a re-break waiting for the next sentence.

## Governed by
- [[architecture]] — the hub; `scripts/publish.py` is the canonical CPV release
  pipeline listed in its parts map. The hub points here for the validator pin and
  the gate's failure modes rather than restating them.


^ATOM-5EQC-RUFU [desc:"the CPV validator ref is ONE constant mirrored at 3 sites; a partial bump silently splits local G3 from CI while both report passed", keywords: local_validate_and_ci_validate_disagree both_gates_said_passed_but_used_different_validators where_is_the_cpv_version_pinned i_bumped_the_validator_and_ci_still_uses_the_old_one cpv_ref_constant, type: project, ocd: 2026-08-01, lmd: 2026-08-01]

The CPV validator ref lives as ONE constant, `CPV_REF` in `scripts/publish.py`, and is mirrored verbatim in `.github/workflows/ci.yml` and `.github/workflows/release.yml`. All three MUST move in the same commit. A bump that misses one leaves the local G3 gate and CI validating with DIFFERENT validators while both report "passed" — that silent split is the whole reason the constant exists. Verify with `grep -rn "claude-plugins-validation@v" scripts/publish.py .github/workflows/*.yml` and confirm exactly one distinct version. [^1]


^ATOM-GL5C-YX00 [desc:"a red --strict gate after a pure git mv was CPV scoping design/archived/ but not design/tasks/; fixed upstream in CPV v4.2.1", keywords: strict_gate_went_red_and_i_changed_no_code exit_4_nit_3_after_moving_files git_mv_turned_validation_red validator_scans_one_lifecycle_folder_but_not_its_sibling is_a_nit_a_real_failure, type: project, ocd: 2026-08-01, lmd: 2026-08-01]

Archiving terminal TRDDs (a pure `git mv` into `design/archived/`, zero content change) once took this repo from exit 0 to exit 4 / NIT=3: CPV `--strict` scanned `design/archived/` but NOT `design/tasks/`, because the exclusion was keyed on the LITERAL path `design/tasks` rather than on the lifecycle corpus. The findings were prose inside terminal TRDD bodies, which the TRDD rules freeze, so there was no source-side fix and the gate was held honestly red rather than green by suppression. Fixed upstream in CPV v4.2.1 — all four lifecycle zones clear, with a non-lifecycle `design/notes/` control still firing so it cannot decay into a blanket `design/` mute. Filed as `Emasoft/claude-plugins-validation#184`.


^ATOM-C2YQ-S4MC [desc:"publish.py G4 sets AIMAESTRO_CLI_REQUIRED=1 so absent frozen CLIs FAIL the release gate instead of silently skipping the skill contracts", keywords: why_does_publish_set_aimaestro_cli_required skill_cli_contracts_skipped_during_publish tests_passed_but_the_cli_checks_never_ran release_gate_green_with_skipped_tests publish_g4_env_var, ocd: 2026-08-02, lmd: 2026-08-02]

**`publish.py` G4 runs `pytest tests/` with `AIMAESTRO_CLI_REQUIRED=1`** (`ce2cd41`).

G4 is MANDATORY and blocks on failures and on zero-collected — but **not on SKIPS**. The
frozen-CLI contracts in `tests/test_skill_cli_contracts.py` skip when a CLI is off `PATH`,
which is correct in CI (the runner has no ai-maestro) and *wrong at publish*: publish runs on
a developer machine where all six CLIs exist, so a skip there means the install broke — and
the release would ship skills whose taught flags and subcommands were never verified, with
the gate still green.

The var is set BY `publish.py`, not left to a human to export: a guard nobody enables is not
a guard. CI leaves it unset and keeps skipping.


^ATOM-ETJG-U10G [desc:"local and remote can report the SAME version, so only git ancestry proves a commit reached the remote", keywords: my_resolution_cites_a_commit_nobody_else_can_see is_this_commit_actually_pushed local_and_remote_both_say_the_same_version how_do_i_prove_a_fix_reached_the_remote, ocd: 2026-08-02, lmd: 2026-08-02]

**A version string cannot tell local from remote.** Measured 2026-08-02: both local `main` and
`origin/main` reported `2.11.0` while 54 commits were local-only.

The only reliable test:

```bash
git merge-base --is-ancestor <sha> origin/main   # false => local-only, unverifiable outside
```

**Do not cite a LOCAL-ONLY sha as evidence when closing an issue.** `main` is protected and
`publish.py` is the only path to the remote, so a batch can sit unpushed for days. An outside
reviewer opened `core#36` after catching exactly this twice — resolution claims citing commits
nobody else could see. Wait for the publish, or say explicitly that the commit is not yet on
the remote. [^2]


^ATOM-LIRS-K5Y5 [desc:"Mega-Linter lints only files changed vs the default branch, so a push TO main lints an EMPTY set and passes trivially while PRs inherit every latent finding in the files they touch.", keywords: ci_is_green_on_main_but_every_pr_fails_lint pr_fails_for_code_i_did_not_write megalinter_validate_all_codebase_false_changed_files_only local_publish_gate_passes_then_ci_goes_red why_main_never_catches_lint_errors, ocd: 2026-08-04, lmd: 2026-08-04]

`.mega-linter.yml` sets `VALIDATE_ALL_CODEBASE: false`, so Mega-Linter lints only what changed
against the default branch. On a push to `main` that set is EMPTY — it lints nothing and the Lint
job passes trivially. On a PR it diffs against `main` and lints whatever that PR touches, so a
one-line dependabot bump to `ci.yml` inherits every pre-existing finding in `ci.yml`. **Main is
structurally incapable of catching these; contributors always do.** Measured 2026-08-04: 19 unique
cspell errors (`anchore`, `PIPESTATUS`, `syft`, `Emasoft`, …) lived in `.github/workflows/` through
many green main builds and surfaced only on dependabot PRs.

The repo had already learned this for a DIFFERENT linter and written it into the same file:
`PYTHON_BANDIT_ARGUMENTS` carries the note that this setting "hides the noise until someone edits a
Python file — and then their PR fails CI for code they did not write (49 of the 57 findings on the
PR that added this line predate it)". Nobody generalised it to `SPELL_CSPELL`. When a linter is
added to `ENABLE_LINTERS`, sweep the whole tree with it ONCE and fix or dictionary the backlog,
because the setting guarantees the backlog lands on whoever next edits the file.

`publish.py` cannot substitute: it lints `scripts/` with ruff+mypy only. Workflow YAML, spelling,
copy-paste and shell are CI's job, so a clean local publish says nothing about them. [^3]


^ATOM-QHY3-BTGA [desc: "the governance mirror rule tables DESCRIBE forbidden attacks and skillaudit flags them; the consent file is ignored since CPV 5.33.0, so the fix is in the detector (CPV#416)", keywords: publish_blocked_on_NIT_skillaudit governance_mirror_trips_the_security_scanner threat_description_prose_flagged_as_attack A2A_rules_flagged_in_references_file cpv_audit_consent_registry mirror_edit_reblocks_publish, ocd: 2026-08-05, lmd: 2027-01-01]
The governance mirror's rule TABLE ROWS (R22.4, R42.1, R42.7, R42.8: prose that FORBIDS attacks) trip skillaudit's A2A_* patterns by design-collision: security documentation describes what it forbids. The rows cannot be reworded here (verbatim mirror, PRRD S3.1). Consent needed CPV >= v5.2.0 and hashing the full stripped disk line [^5]; CPV stopped reading .cpv-audit-consent.json in v5.33.0, and consent entries are forbidden by the owner's never-suppress rule, so the fix is a more precise detector: filed as claude-plugins-validation#416 [^7]. The pin stays at v5.4.0 until then. Run locally, v5.4.0 stops at its own integrity-manifest check (exit 2, claude-plugins-validation#417), so publish cannot pass; GitHub CI still passes because it skips that download. The move of all three pins to v5.39.8 is an open pull request (TRDD-G0A2XIWP). [^4]
#195): each entry pins (file, ruleId, sha256 of the **FULL stripped disk line** — NOT the
scanner's truncated `[:200]` lineContent) and turns that already-demoted finding into a
visible consented WARNING. Consequences: any edit to a consented mirror line re-blocks
publish until the registry is regenerated (that is the feature); a registry can never touch
a live finding; muting rules or editing the verbatim mirror body remain forbidden. [^4]


^ATOM-H2ZK-LGHZ [desc:"The release commit staged with git add -A, sweeping UNTRACKED files into a public irreversible commit; it now stages tracked paths BY NAME and exits non-zero rather than falling back", keywords: publish_committed_a_file_I_never_staged release_commit_contains_a_scratch_file git_add_-A_in_publish untracked_swept_into_a_release how_does_publish_stage_files, type: project, ocd: 2026-08-11, lmd: 2026-08-11]

`publish.py`'s commit stage ran `git add -A`. Stage 1 checks the tree is clean, but stages
7-9 (version bump, README badge, changelog, `uv.lock`) all run AFTER that check — so any
scratch note, tool temp output, or report appearing in that window was swept into a
**pushed, tagged, irreversible** release commit with nobody reviewing the diff.

Replaced by `_stage_tracked_modifications()`: reads `git status --porcelain=v1 -uall`,
stages tracked paths BY NAME, prints the list, names any untracked paths it is skipping,
and **exits non-zero when the porcelain is unreadable** — the tempting fallback there is
exactly `git add -A`, and it would fire precisely when nobody can see what is being staged.

Three details that matter in practice: porcelain prints `R  old -> new`, so a rename must
stage the RIGHT side; paths with spaces/unicode arrive quoted and need the quotes stripped;
and `git add --` before the paths stops a file named like a flag from becoming one.

Found by the INTEGRATOR session in its own copy of the shared scaffold — *"worth a grep in
your tree too if it shares the scaffold"* — and CORE did. Filed upstream as `CPV#206`.


^ATOM-40UG-ZR2T [desc:"git-cliff --unreleased with -o OVERWRITES CHANGELOG.md, so every release destroyed its predecessor's section; --prepend fixes it, and the lost sections are rebuildable from the tags", keywords: CHANGELOG_lost_its_old_versions only_one_section_in_the_changelog changelog_history_destroyed_on_release git-cliff_overwrote_the_file release_notes_contain_the_whole_history, type: project, ocd: 2026-08-11, lmd: 2026-08-11]

Step 9 ran `git-cliff --bump --unreleased --tag <v> -o CHANGELOG.md`. With `--unreleased`,
git-cliff emits ONLY the current range and the redirect truncates the file — so **every
release deleted its predecessor's section**. CORE's changelog carried 5 sections when the
tags said 47. Fix: `--prepend CHANGELOG.md` (the `-o` form survives only for a repo where
the file does not exist yet).

**The loss is recoverable**: `git-cliff --output CHANGELOG.md` over ALL tags (no
`--unreleased`) rebuilds the history from the commits, which were the real record all
along — 5 to 47 sections here, back to `## [2.1.0]`.

**The two changes are ONE change.** Step 11 passed the same file to
`gh release create --notes-file`, so the file and the notes were identical BY ACCIDENT
while the file held one section. Making it cumulative without also extracting just the
newest section publishes the entire project history as every release's notes.

**And the lesson that generalises:** the canonical fix shipped in CPV's emitter at v5.3.0,
but this repo's `publish.py` is DRIFTED from that scaffold (`RC-PIPELINE-DRIFT-001`), so
bumping the CPV pin to v5.4.0 delivered **none** of it. I bumped the pin and briefly
believed the fix had arrived with it. **Verify the behaviour, not the version.**


^ATOM-FX5I-7JNB [desc:"Publish died twice on a concurrent .git/index.lock; it now waits (bounded) before every index-writing git subcommand and takes --no-optional-locks on its own reads", keywords: publish_died_at_the_commit_step Unable_to_create_index.lock_during_publish release_left_bump_artifacts_on_disk publish_and_the_heartbeat_collide, type: project, ocd: 2026-08-11, lmd: 2026-08-11]

Two publishes died at step 10 (`Unable to create '.git/index.lock'`), each leaving the
version-bump artifacts on disk. Cause measured on git 2.55.0: **`git status` WRITES
`.git/index.lock`** to refresh its stat cache, and **fails SOFT** (exit 0 even when denied
it). So any read-only-looking background sweep that runs `git status` on the repo (a
periodic drift detector, an IDE indexer, another agent session) silently kills the writer
while reporting success. Full measurement lives in the USER-scope page
[[git-concurrent-readers-take-the-index-lock]].

Two changes here: `run()` awaits the lock before every index-writing subcommand
(`add|commit|rm|mv|checkout|restore|reset|stash`), centralised there so a `git add` added
later inherits it; and publish's own two `git status` reads take `--no-optional-locks`, so
the pipeline stops creating the lock it guards against.

The git dir is resolved with `git rev-parse --absolute-git-dir`, never `cwd/.git` — in a
linked worktree `.git` is a FILE, so a path guess would watch a lock that never appears and
the wait would pass instantly: green precisely when not working.

**Scope limit worth knowing:** the wait lives in `publish.py`'s runner, so a plain shell
`git commit` by the agent does NOT get it, and has hit the same lock since.

## See also
- [[governance-mirror-sync]] — cites this page's CLI-contract-strictness rationale when
  explaining why the mirror-sync test fires on `main` advancing.
- [[test-guard-methodology]] — cites this page's validator-pin/failure-mode detail from
  its own test-guard atoms (the mirror-stamp arity guard and the skill/CLI test layers).

## Notes and lessons learned

[^1]: [id:ATOM-998W-KR6T, status:valid, desc:"a version restated in a second page is a fact that will go stale silently — name the owning page instead", keywords:"the_docs_say_one_version_and_the_code_says_another my_architecture_page_still_cites_the_old_pin where_should_a_version_number_live two_pages_disagree_about_a_dependency_version stale_version_in_an_overview_page", ocd:2026-08-01, lmd:2026-08-01] DO NOT restate a pinned version number in an overview/hub page that another page already owns, BECAUSE nothing fails when the copy rots — `architecture.md` still read "pinned `@v3.5.0`" after two bumps (v3.5.0 -> v3.22.3 -> v4.2.1) and would have told the next reader to validate against a version this repo has not used since 2026-07-26. DO name the owning page ([[publish-and-validation-gate]]) and let the version live in exactly one place, next to the command that proves it.
[^2]: [id:ATOM-2LQ6-O5ZA, status:valid, desc:"mark a local sha AS local at the point of citation — knowing the rule did not stop me repeating it three times in one day", keywords:"i_cited_a_sha_nobody_can_fetch gh_api_commits_returns_422_no_commit_found they_cannot_see_the_commit_i_referenced how_should_i_cite_an_unpushed_commit my_memory_had_the_rule_and_i_broke_it_anyway", ocd:2026-08-02, lmd:2026-08-02] DO NOT cite a bare sha as evidence while the delivery gate is held, and DO NOT rely on REMEMBERING that rule, BECAUSE a bare sha reads as a promise the reader can verify — and the correct next step ("fetch it and check") silently cannot be taken, so the fallback is to trust the citation. Measured 2026-08-02: a peer ran `gh api repos/…/commits/07db70e` → **422 No commit found** and checked three repos before concluding it was a delivery gap, not a typo; **all SIX shas I cited that day were local-only**, and I had authored the atom above warning about this a few hours earlier. It did not fire because I wrote it about CLOSING issues and then cited shas in *discussion* — a rule scoped to one surface does not generalize itself. DO write the marker INTO the citation — `07db70e (local, unpushed)` — which is mechanical, needs no recall, and distinguishes "not fetched yet" from "not fetchable"; the peer proposed it after making the identical mistake, which is how a convention beats a memory.
[^3]: [id:ATOM-L3C0-JQGE, status:valid, desc:"A fail-fast job reveals its next defect only after the previous one is fixed — so N red causes look like N regressions.", keywords:"i_fixed_the_ci_failure_and_a_new_one_appeared does_each_fix_cause_the_next_failure cheap_fail_first_job_aborts_before_later_steps three_red_causes_stacked_in_one_job is_the_job_clean_after_one_green_step", ocd:2026-08-04, lmd:2026-08-04] DO NOT read "I fixed it and now something ELSE fails" as having caused a regression, BECAUSE a cheap-fail-first job aborts at its first failing step, so every later step's defects are invisible until that one is green: on 2026-08-04 the Lint job hid three independent, all pre-existing causes behind each other — actionlint SC2086, then Commitlint's rejected `deps:` prefix, then 19 cspell words — and each fix looked like it broke the next thing. DO expect a fail-fast pipeline to reveal defects one at a time, budget for several rounds rather than one, and confirm a job is CLEAN by reading every step's status, never by seeing the previously-failing step turn green.
[^4]: [id:ATOM-GSVC-UQT2, status:valid, supersedes:ATOM-QHY3-BTGA, desc:"RESOLVED 2026-08-06: CPV v5.2.0 shipped the consent registry (PR #195, hardened at merge — lineSha256 = sha256 of the FULL stripped disk line, NOT the [:200] lineContent recipe); v3.0.5 published clea", keywords:"consent_registry_hash_recipe_full_line_not_truncated editing_the_governance_mirror_re-blocks_publish regenerate_cpv_audit_consent_after_mirror_edits publish_unblocked_by_cpv_v5.2.0 lineSha256_recipe_changed_at_merge", ocd:2026-08-06, lmd:2026-08-06] DO NOT hash consent-registry entries with the scanner's truncated `line.strip()[:200]` lineContent recipe, BECAUSE the merged v5.2.0 semantics hash the FULL stripped line read from disk (the maintainer closed the truncation hole at merge) — two of core's three entries silently failed to match until regenerated, and any future edit to a consented mirror line re-blocks publish by design. DO regenerate `.cpv-audit-consent.json` with full-line sha256 after ANY edit to the governance mirror, and expect the finding to re-block until you do — that is the feature, not a bug. SUPERSEDED BODY: The v5.2.0 governance-mirror sync cannot publish until upstream `claude-plugins-validation#194` ships: skillaudit's A2A_* patterns match the mirror's own rule TABLE ROWS (R22.4/R42.1/R42.7 — prose FORBIDDING the attacks), the demote lands at NIT, and NIT blocks `--strict`. Verified against BOTH the pinned CPV v4.2.1 and latest v5.1.5 (same 3 findings, rc=4), so bumping `CPV_REF` does not help. No sanctioned path exists for this content class: the issue-#101 audit-consent sentinel anchors only to FENCED markdown blocks (table rows have no fence), the issue-#38 doc-only suppression deliberately excludes `skills/*/references/` (instruction-loadable), and the "needs review" demote state has no recordable verdict. Resolutions that are FORBIDDEN: muting the rule, editing the verbatim mirror body, relocating the mirror out of references/ (breaks the skill's discovery contract). The only move is the upstream fix; then re-run `publish.py --patch`.
[^5]: [id:ATOM-Z4T6-NB25, status:valid, desc:"The correct consent-hash recipe is the NAIVE one — the trap only catches you if you reach for the scanner's lineContent field because it looks authoritative", keywords:"consent_entry_matches_nothing_and_I_do_not_know_why my_lineSha256_is_right_but_publish_still_blocks which_field_do_I_hash_for_cpv_audit_consent lineContent_looks_authoritative_so_I_used_it did_I_dodge_the_truncation_trap_without_knowing consent_file_present_but_validator_predates_the_feature consent_registry_is_a_no-op_on_an_old_CPV_pin", ocd:2026-08-07, lmd:2026-08-07] DO NOT reach for the scanner report's `lineContent` field when building a `.cpv-audit-consent.json` entry, and DO NOT assume a present consent file is doing anything. BECAUSE the correct hash is the NAIVE one — read the line off disk and `sha256(line.strip())` — so the trap only catches whoever reaches past the file for the report's field because it looks more authoritative; CPV's own 5.2.0 source says the truncation was closed deliberately, since hashing a 200-char-truncated value would let an edit BEYOND char 200 silently inherit the old consent. Two agents hit this the same day and the one who got it right did so by ACCIDENT (obvious path = correct path, on an 880-char line that would otherwise have bitten). Separately: a perfectly valid consent file against a pre-#194 validator is not a subtle failure but a NO-OP — the gate that runs is whatever `CPV_REF` pins. DO hash the full stripped disk line, and before debugging a non-matching entry CHECK THE PINNED VALIDATOR VERSION FIRST (`grep -rn "claude-plugins-validation@v" scripts/publish.py .github/workflows/*.yml`) — consent needs CPV >= v5.2.0 to exist at all.
[^6]: [id:ATOM-UDFC-E74F, status:valid, desc:"the test's own shallow-clone guard could never fire, because it tested for an ABSENT answer while shallow returns a wrong one", keywords:"absence_check_cannot_detect_truncation guard_never_fires shallow_clone_returns_a_valid_wrong_answer unmeasured_is_not_clean skip_on_empty_output degraded_input", ocd:2026-08-15, lmd:2026-08-15] DO NOT infer a degraded environment from an EMPTY or ERROR result, BECAUSE a degraded source often returns a well-formed answer that is simply wrong — the shallow clone returned a valid timestamp, so the test's `if returncode != 0 or not stdout: skip("shallow clone or unborn branch")` guard could never fire, and its comment asserted a protection it did not have for as long as it existed. DO probe the degradation DIRECTLY and BEFORE the read (`git rev-parse --is-shallow-repository`), and make the degraded branch say UNMEASURED — naming the remedy — never "clean".
[^7]: [keywords: consent_file_ignored_by_CPV cpv_audit_consent_no_longer_read_since_5.33.0 governance_rules_file_fails_cpv_strict A2A_CROSS_AGENT_INJECT_on_governance_rule_row A2A_AGENT_IMPERSONATION_on_governance_rule_row can_I_add_a_consent_entry demoted_needs_review_NIT_blocks_strict verbatim_governance_mirror_cannot_be_reworded claude-plugins-validation_416 CPV_pin_v5.4.0_still_reads_consent delete_cpv-audit-consent.json, ocd: 2027-01-01, lmd: 2027-01-01, id: ATOM-SIT1-KSFD, supersedes: ATOM-QHY3-BTGA, status: superseded] DO NOT treat .cpv-audit-consent.json as the sanctioned way past the governance-mirror A2A findings, BECAUSE CPV stopped reading it in v5.33.0 (ai-maestro-plugin#90) and the owner's 2026-10-17 rule forbids consent entries, exclusions and demotions outright. DO report the false positive so the detector is fixed (claude-plugins-validation#416, filed 2027-01-01); the file keeps working only under the pinned CPV v5.4.0 and stays until that pin moves (TRDD-G0A2XIWP). SUPERSEDED BODY: The governance mirror's rule TABLE ROWS (R22.4/R42.1/R42.7 — prose FORBIDDING attacks) trip skillaudit's A2A_* patterns by design-collision: security documentation describes what it forbids. The sanctioned path is the **audit-consent registry** (`.cpv-audit-consent.json` at plugin root, shipped via `claude-plugins-validation#194`/PR
