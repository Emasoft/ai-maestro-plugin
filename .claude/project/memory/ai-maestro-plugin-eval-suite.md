---
name: ai-maestro-plugin-eval-suite
description: "the eval case timed out even after I bumped the timeout / hook contract case times out at 240s and 360s / the without arm hung at zero turns / why does the eval run die with no assistant messages / the sandbox denied my Glob outside cwd / eval prompts must embed their facts because the sandbox cwd is empty / where is this repo's eval suite debugging history / did the eval suite ever pass and where is the proof run / what does this repo still owe for the eval CI gate / the eval CI gate must assert case count not exit code / which judge model produced the green eval run / is there a plugin-fired eval case yet / the ablation delta was 0.00 on all four cases / eval suite proves doc correctness not plugin behavior / where do eval run artifacts live in this repo"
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

Open CI debt (as of 2026-10-03, task #1 pending): wire evals into .github/workflows/ci.yml — the gate MUST assert the case count parsed from aggregate-result.json, never bare exit 0 (the CLI exits 0 on usage errors and on misloaded suites, so a silent no-op gate passes); judge-model sonnet produced the green run; the @2 pin decision from the CI review rides the same commit.

## Notes and lessons learned
