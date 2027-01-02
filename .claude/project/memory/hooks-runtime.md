---
name: hooks-runtime
description: "directory guard returns allow or abstains / why does the PreToolUse guard emit nothing / permission prompts suppressed by our own hook / is it safe to return allow from our guard / does CORE ship any agents / sub agents do not inherit the memory contract / which hook events could CORE still adopt / how many hook events does Claude Code have / hook drops state after the next event / why did this agent stop / lastError missing / askuserquestion not captured in chat-state / blocked agent looks healthy / the directory guard allowed a write to the home folder / rm -rf ~ was not blocked / guard tests fail only in a checkout under /tmp"
ocd: 2026-08-05
lmd: 2027-01-02
metadata:
  node_type: memory
  type: project
  tier: component
  globs: ["scripts/**", ".claude-plugin/**"]
publish-globally: false
split-lineage: cc9840b5939c4effac960eb58cab1b1e
---

# hooks-runtime

CORE's hook-layer behaviour: the `directory-guard.cjs` PreToolUse abstain/allow/deny
contract, the `agents/` directory gap in the memory-contract claim, which of Claude
Code's 29 hook events CORE registers, and `ai-maestro-hook.cjs`'s state-carry fields.

^ATOM-KXTI-U3Q2 [desc:"the PreToolUse directory-guard ABSTAINS (emits nothing) wherever it has no jurisdiction; returning allow there is a permission bypass, not a no-op", keywords: directory_guard_returns_allow_or_abstains why_does_the_pretooluse_guard_emit_nothing permission_prompts_suppressed_by_our_own_hook non_agent_session_guard_behaviour is_it_safe_to_return_allow_from_our_guard, ocd: 2026-08-05, lmd: 2026-08-05]

`scripts/directory-guard.cjs` (PreToolUse, matcher `Bash|Write|Edit|NotebookEdit`) has exactly three
outcomes, and the third is load-bearing: **deny** where a sandboxed write escapes its root, **allow**
only where it affirmatively vouches for a write inside a resolved `AGENT_WORK_DIR`, and **abstain —
emit no stdout at all** on every path where it has no jurisdiction (an ordinary non-agent session, or
a tool outside the matcher).

`permissionDecision: "allow"` is NOT "step aside". It is an affirmative override that skips the
user's permission prompt AND their configured rules, so returning it from a no-jurisdiction path
silently auto-approves the four highest-risk tools for anyone who installs the plugin. That shipped
in 2.9.0–2.11.0 and was fixed in `0683e1b`; the guard reached that state by fixing an earlier
fail-CLOSED bug (#22, a deny that bricked every interactive session) and over-correcting straight to
allow, skipping abstain. Abstaining satisfies #22 equally well — it does not deny — without granting.

`tests/test_directory_guard_bash.py::test_non_agent_session_without_work_dir_abstains_instead_of_allowing`
requires EMPTY stdout and names `allow` explicitly in its failure message, so a future
over-correction fails loudly instead of passing as "not denied".


^ATOM-2JGQ-JEAV [desc:"CLAUDE.md claims the memory contract is repeated in each agents/ prompt, but CORE ships no agents at all — the stated safeguard does not exist", keywords: claude_md_says_agents_prompts_repeat_the_memory_contract does_core_ship_any_agents where_are_the_agent_prompts sub_agents_do_not_inherit_the_memory_contract agents_directory_missing, ocd: 2026-08-05, lmd: 2026-08-05]

`CLAUDE.md` (the PROACTIVE MEMORY CONTRACT section) states the contract "is repeated in each
`agents/` prompt for that reason", justifying it with "sub-agents inherit nothing". **CORE ships
zero agents**: there is no `agents/` directory, `plugin.json` has no `agents` key, and the only
files matching `*agent*` are SKILLS *about* agents (`agent-identity`, `agent-messaging`,
`ai-maestro-agents-management`, `agent-repo-workflow`).

So the safeguard the sentence promises is absent — any sub-agent CORE spawns receives no memory
contract, while the file asserts otherwise. Verified 2026-08-05. Left unfixed deliberately:
`CLAUDE.md` is the owner's instruction file, and the fix is a judgement call between dropping the
clause and actually adding the agent prompts it promises.

Related: `tests/test_claude_code_platform_contracts.py::test_no_agent_name_contains_a_colon` scans
`agents/` and therefore currently proves nothing (it guards `if ... .is_dir() else []`). That is
correct behaviour for an optional directory, not a broken glob — but it means the 2.1.218 colon
rule has no live coverage here.


^ATOM-N3UF-12WL [desc:"CORE registers 12 of Claude Code's 29 hook events; TeammateIdle is the one with a real AMP fit, deliberately NOT adopted pending a decision", keywords: which_hook_events_could_core_still_adopt teammate_idle_hook_for_amp_inbox how_many_hook_events_does_claude_code_have should_core_register_more_hooks unused_hook_events, ocd: 2026-08-05, lmd: 2026-08-05]

Claude Code 2.1.222 dispatches **29** hook events; CORE registers **12**, all valid (locked by
`test_every_registered_hook_event_is_one_claude_code_actually_dispatches`, commit `61db3f6`). The
authoritative list comes from the binary's own enum, not the docs:

    strings -a "$(readlink "$(command -v claude)")" | grep -A18 -x 'PreToolUse'

The 17 unregistered events are a DESIGN CHOICE, not a gap — each hook costs a process spawn per
occurrence. One is worth revisiting: **`TeammateIdle`**, which exposes `executeTeammateIdleHooks`
and the string "TeammateIdle hook prevented continuation", i.e. it can stop an idle teammate from
halting. That is a direct fit for AMP — an idle teammate could drain its inbox instead of stopping.

Deliberately NOT built (2026-08-05): adding it changes behaviour for every plugin inheriting CORE,
so it is a proposal awaiting the owner, not alignment work. Also unregistered and plausibly useful
later: `TaskCreated`/`TaskCompleted` (kanban), `DirectoryAdded`, `ConfigChange`.


^ATOM-TKLL-H9B7 [desc:"ai-maestro-hook writeState has two CARRY-THROUGH fields (subagentCount, lastError) — a write that omits one must preserve the prior value, or a later event silently erases state a supervisor needs", keywords: hook_drops_state_after_the_next_event why_did_this_agent_stop lastError_missing errorType_gone_a_second_later subagentCount_reset_to_zero_mid_fanout, ocd: 2026-08-06, lmd: 2026-08-06]

`writeState` in `scripts/ai-maestro-hook.cjs` has TWO carry-through fields, and both exist
because a later event silently erased state a supervisor needed: `subagentCount` (#17) and
`lastError` (#58 — `status:'error'` and `errorType` describe only the CURRENT event, so the next
event of any kind made "why did this agent stop" unanswerable; the terminal cannot answer it
either, being a live tail that a scrolled-off error has left). `lastError` carries its own `at` so
a consumer judges staleness instead of being told nothing happened. An explicit value always wins
over the carry, so a handler resets deliberately (`subagentCount: 0`, `lastError: null`). [^4]


^ATOM-VN4C-8QRP [desc:"a GENERIC hook notification must never overwrite a more SPECIFIC pending classification — Notification(permission_prompt) fires for AskUserQuestion too and used to clobber the captured question", keywords: askuserquestion_not_captured_in_chat-state read-prompt_returns_null_but_a_menu_is_on_screen notificationType_is_permission_prompt_for_a_question blocked_agent_looks_healthy question_text_never_recorded, ocd: 2026-08-06, lmd: 2026-08-06]

The `Notification(permission_prompt)` handler must NOT clobber a pending `AskUserQuestion`.
Claude Code emits that notification for question blocks too, and the handler used to rebuild
state from a whitelist keeping only a recent `permission_request` — dropping `questions` and
downgrading `notificationType` from `question` to `permission_prompt` about a second after
`PreToolUse` had captured it. Measured server-side: question text captured **0 of 419** live
state files, so `read-prompt` answered `null` for the one prompt shape that blocks an agent
forever and a stalled agent read as healthy (#59). The invariant: **a GENERIC notification never
overwrites a more SPECIFIC classification that is still pending.** That carry-through takes **no
age bound** — `PostToolUse` is what ends the state, and a blocked agent stays blocked for hours
(17h observed), so any window would re-drop the question in exactly the case it exists for.


^ATOM-9OV3-V7QI [desc: "the directory guard allowed rm -rf ~/Documents and inline python/awk writes from the agent's own folder: ~ and quoted targets resolved as relative; tests run from outside hid it (#96)", keywords: agent_deleted_files_in_the_home_folder_despite_the_guard directory_guard_allows_tilde_path guard_allows_writes_to_HOME python_-c_open_write_not_blocked awk_redirect_inside_program_not_blocked guard_tests_pass_but_the_guard_does_not_block guard_tests_fail_only_in_a_checkout_under_tmp test_bypass_is_denied_fails_with_allow path.resolve_treats_tilde_as_relative deny_test_passes_for_the_wrong_reason which_folder_do_the_guard_tests_run_from inline_code_write_bypass, ocd: 2027-01-02, lmd: 2027-01-02]
The directory guard must turn a captured word into the path the SHELL or the interpreter would use (`resolveTarget` in `scripts/directory-guard.cjs`) before it checks the sandbox. Until #96 it called `path.resolve()` on the raw word. `~/x`, `$HOME/x` and `"/etc/x"` (an inner quote kept from inline code) do not start with `/`, so they resolved under the current folder. An agent normally runs INSIDE its work folder, so `rm -rf ~/Documents` and `python3 -c 'open("/etc/passwd","w")'` were allowed.

The test suite stayed green for months because it started the guard from the repo folder, which is OUTSIDE the test sandbox: a wrongly resolved word was denied there by accident. The bug showed only when the suite ran from a checkout under `/tmp`, an allowed folder. So every deny case now also runs with the current folder set to the work folder. Do the same for a new deny case.

Inline `open()` is judged by its mode: no mode or a plain read mode is allowed, anything else counts as a write. Every target of `rm`, `rmdir` and `tee` is checked.

How a command line is split, and what follows a `cd`, is in the atom on #99 and #103.


^ATOM-BVNN-R2E4 [desc: "the directory guard resolves links on both sides before it allows a write: a link in the work folder that leads out, a missing file behind a link, and rm of a link itself (#98)", keywords: guard_allows_a_write_through_a_symlink symlink_in_the_work_folder_leads_out_of_the_sandbox symlink_escape_directory_guard realpathSync_fails_on_a_dangling_link rm_of_a_symlink_is_denied write_to_a_linked_folder_is_blocked second_rm_target_inside_sh_-c_not_checked rm_after_a_heredoc_not_checked directory_guard_hook_timeout guard_too_slow_on_a_long_path PreToolUse_hook_cut_off_after_3_seconds isAllowedPath_realPathOf_placeOf redirect_through_a_link_allowed_by_the_guard, ocd: 2027-01-02, lmd: 2027-01-02]
The directory guard compares REAL places: `isAllowedPath` in `scripts/directory-guard.cjs` resolves links on both sides, for the target and for each allowed folder. Until #98 the Bash checks compared names only, so a link inside the work folder that leads out of it let `echo a > out/x` and `rm out/x` through. Write and Edit followed links, but not when the folder of the file was missing and not through a link to a file that does not exist yet.

Facts that decide the code:

- `fs.realpathSync()` throws for a link to a missing file, and the usual fallback (resolve the parent, add the name) then calls that link an inside file. A write creates the file at the far end. `followLinks` reads the links one name at a time instead.
- `link/../x` has two meanings. The system follows the link first; tools that tidy the path first do not. Both readings must be allowed.
- `rm link` removes the link, so only its own place counts (`placeOf`). `rm link/` and `rm link/*` act behind it.
- The work folder itself may be a link. The agent's message and state folders are checked with `placeOf`, so swapping one for a link opens nothing.
- Time is part of the security: the hook has 3 seconds, and a guard that is cut off blocks nothing. A path of 32,500 made-up folders took 36 seconds in the first version. The walk now stops at the first missing name, because nothing below it can be a link. Time every new loop with a 65,000-character command.


^ATOM-JACJ-V2TD [desc: "the directory guard reads targets from the words of each command: what follows cp or mv does not hide them, cd moves them, heredoc scripts are read, variables are unknown (#99, #103)", keywords: cp_to_an_outside_path_allowed_when_another_line_follows guard_misses_a_multi-line_command guard_denies_chmod_because_of_the_next_line cd_then_relative_write_allowed false_denial_python_open_variable sys.argv_read_as_a_file_name heredoc_script_not_checked_by_the_guard splitCommands_checkCommandWords_changedFiles npm_install_denied_by_the_directory_guard awk_comparison_denied_as_a_redirect cd_in_a_pipe_or_background, ocd: 2027-01-02, lmd: 2027-01-02]
`checkCommandWords` in `scripts/directory-guard.cjs` takes targets from the real words of each command. The older patterns over the whole text stay only as a fallback for a command behind another, such as `timeout 5 cp a b`. They took the last word of the text for the target, so until #103 `cp a /etc/zz` was allowed when a next line, a comment or `2>&1` followed.

- The script of `sh -c` or `eval`, and a heredoc fed to a shell, are command lines of their own (#98, #102). A heredoc fed to python, node, ruby or perl is read as inline code.
- A `cd`, `pushd` or `popd` moves the relative targets after it; a subshell keeps its own (#99). The starting folder counts too, because a `cd` can fail.
- A later `cd` right before or after a pipe or `&`, or that ends an `&&` or `||` chain, may not take effect: the forbidden folder then counts. Not seen: `cd /tmp && ls &`, `{ cd /tmp; } | cat`, `false && cd /tmp && ls`, and a `cd` in an `if` that does not run.
- A bare name in code (`open(p, "w")`, `sys.argv[1]`) and a word that starts with `$` are unknown, not files. Judging them as files denied 14 of 420 real commands.

Not covered: values of variables, code run from files, a heredoc that reaches a shell through another program, calls in inline code that `findInlineWrites` does not know (`shutil.copy`, `os.rename`, `subprocess`), and `touch`, `mkdir`, `truncate`, `unlink`, `rsync` and the source of `mv` (#102).


^ATOM-X3KF-60WP [desc: "no OS sandbox confines AI Maestro agents in tmux yet (Docker agents are in a container), so the directory guard is the main layer; how to test a guard change against real commands", keywords: is_there_an_OS_sandbox_for_agents launcher_sandbox-exec_profile_not_applied is_the_directory_guard_the_hard_limit can_an_agent_write_outside_its_work_folder defense_in_depth_claim_is_wrong how_to_test_the_directory_guard compare_old_and_new_guard_on_real_commands false_positives_of_the_guard guard_test_passes_on_macOS_and_fails_on_Linux tmp_path_is_always_allowed, ocd: 2027-01-02, lmd: 2027-01-02]
For an agent that runs in tmux, the directory guard is the main thing that keeps it in its folder. An agent made by the Docker route of ai-maestro is in a container that mounts its work folder. The guard's header used to present an OS sandbox of the launcher as the hard limit. Checked 2027-01-02 in the ai-maestro source (85eae86b4): `lib/agent-sandbox-profile.ts` builds a macOS profile, but nothing applies it when an agent starts (card TRDD-O0RHX7K6, blocked), and it denies listed places instead of allowing only the work folder. Check again before relying on it.

To test a guard change, also run the old and the new guard over real Bash commands from the local session logs and compare the answers. Cases written by hand missed every one of the false denials that this found.

In a test, `../x` from `tmp_path` proves nothing on Linux: pytest folders are under `/tmp`, which is always allowed. Use the `linked_work` fixture.

## Governed by
- [[architecture]] — the functionality hub this component sits under (its `## Applies to`
  carries the reciprocal link).

## Notes and lessons learned
[^4]: [id:ATOM-IW75-RF2M, status:valid, desc:"writerVersion must come from __dirname, never $CLAUDE_PLUGIN_ROOT — a wrong stamp is worse than none (#60, 2026-08-06)", keywords:"plugin_version_stamp_on_chat-state writerVersion_field CLAUDE_PLUGIN_ROOT_wrong_plugin_version how_does_the_hook_know_its_own_version is_the_version_stamp_redundant stale_producer_detection", ocd:2026-08-06, lmd:2026-08-06] DO NOT resolve the plugin version (or any plugin-root path) inside `scripts/ai-maestro-hook.cjs` from `$CLAUDE_PLUGIN_ROOT`, and DO NOT drop the `writerVersion` stamp as redundant. BECAUSE that env var names whichever plugin's context spawned the hook process, not this plugin, so it can stamp ANOTHER plugin's version onto our state record — and a wrong stamp is worse than none, since `writerVersion` is the one field a fleet consumer trusts to decide the producer is current (it is what lets the server distinguish 'no question pending' from 'this agent still runs the #59 clobber bug', which demand opposite actions). DO resolve from `__dirname`, whose value is the file's own location and cannot be wrong; the regression test passes with `CLAUDE_PLUGIN_ROOT` deliberately pointed elsewhere, so keep it that way.
