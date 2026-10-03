---
name: ai-maestro-plugin-eval-suite
description: "the eval case timed out even after I bumped the timeout / hook contract case times out at 240s and 360s / the without arm hung at zero turns / why does the eval run die with no assistant messages / the sandbox denied my Glob outside cwd / eval prompts must embed their facts because the sandbox cwd is empty / where is this repo's eval suite debugging history / did the eval suite ever pass and where is the proof run / what does this repo still owe for the eval CI gate / the eval CI gate must assert case count not exit code / why did the gate pass on a broken suite / ci job green but eval never ran / exit 0 is not a pass signal for claude plugin eval / which judge model produced the green eval run / is there a plugin-fired eval case yet / the ablation delta was 0.00 on all four cases / eval suite proves doc correctness not plugin behavior / where do eval run artifacts live in this repo"
ocd: 2026-10-03
lmd: 2026-10-03
publish-globally: false
metadata:
  node_type: memory
  type: project
  tier: component
  functionality: this repo's claude plugin eval suite: history, proof run, and open CI debt
  globs: [evals/**]
---

# ai-maestro-plugin-eval-suite


^ATOM-WW1U-8XQ6 [desc: "eval sandbox cwd is EMPTY — prompts must embed every fact; ablation delta 0.00 = no discriminating power; CI gate must assert case count", keywords: sandbox_cwd_empty glob_empty_tree eval_run_timeout_no_assistant_messages prompt_embed_facts_inline no_absolute_paths_in_eval_prompts with-without_ablation_delta_0.00 judge_model_sonnet proof_run_evals_results eval_ci_gate_assert_case_count_not_exit_code timeout_seconds_bump permissionrequest_hook_contract_case statusline-not-applicable_should-not-fire_case, ocd: 2026-10-03, lmd: 2026-10-03]

The eval suite (evals/, committed e8c195c) runs cases inside a SANDBOX cwd (/private/tmp/e-XXXX/home/cwd) containing only a bare git skeleton — the plugin's files are NOT copied in. DO NOT write eval prompts that point at repo-relative paths (skills/ama-statusline/SKILL.md); the agent globbed an empty tree, hit the 300s timeout with zero useful turns, or politely gave up. Every fact the case needs must be EMBEDDED in prompt.md itself; the should-NOT-fire case (`statusline-not-applicable`) and the CI gate floor both follow from this.

The first full-suite proof run (2026-10-03, all 4 cases 1.00 in BOTH ablation arms, ~$0.62) lives in evals/results/ — result dirs are timestamped aggregate-result.json files; `partial: False` means the run completed. The ablation delta 0.00 on every case means the plugin arm adds nothing measurable — the suite proves DOC correctness, not plugin behavior; that is by design for now.

Open CI debt (as of 2026-10-03, task #1 pending): wire evals into .github/workflows/ci.yml — the gate MUST assert the case count parsed from aggregate-result.json, never bare exit 0 (the CLI exits 0 on usage errors and on misloaded suites, so a silent no-op gate passes); judge-model sonnet produced the green run; the @2 pin decision from the CI review rides the same commit. [^1]

## Notes and lessons learned

[^1]: [id: ATOM-HH0C-JVL8, status: valid, desc: "DO NOT trust claude plugin eval exit 0 as a pass signal, BECAUSE demonstrated 2026-10-03: a nonexistent target (usage error AND misload) both exit 0 with 0 case(s) and $0.00. DO assert the case count ", keywords: "exit_0_not_a_pass_signal cli_exits_0_on_usage_error eval_gate_silent_no-op misloaded_suite_exits_0 assert_case_count_not_exit_code nonexistent_target_exits_0 why_did_the_gate_pass_on_a_broken_suite ci_job_green_but_eval_never_ran 0_cases_0_cost aggregate-result.json_case_count plugin_eval_usage_error_exit_code claude_plugin_eval_verify_exit_semantics", ocd: 2026-10-03, lmd: 2026-10-03] Verbatim demonstration (2026-10-03): `claude plugin eval list-nonexistent-suite` and `claude plugin eval run evals/does-not-exist` each printed "✗ ... no such file or directory", a table header, "0 case(s) · 0s · $0.00", and exited 0. The round-2 review had flagged this as review-inferred; it is now observed. Any CI gate on this suite must count cases in aggregate-result.json, never branch on exit code.
