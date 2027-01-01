# Claude Code alignment scan — ai-maestro-plugin vs CC 2.1.259–2.1.287

> **Status 2027-01-01.** Start the next scan at 2.1.288; this one covers everything up to 2.1.287.
> Done since: native `claude plugin validate` in CI, the eval suite (`evals/`), the Claude Mods
> research (TRDD-F8A6A872), the `spend_limit` statusline fields, the README and REFERENCE notes.
> Still open: run `/doctor prompt-audit` and `/skill-doctor` on the skills and commands, run the
> eval suite in CI, and decide on a `verify` skill and on declared user options.

Window: changelog 2026-09-02 → 2026-10-02 (26 versions, 1903 lines).
Method: quicksilver bulk filter over every changelog line (175 matched, borderline reviewed), then targeted verification of each candidate against the repo. Plugin-relevant exclusions applied per task: terminal UI, screen reader, IDE-extension, remote/desktop-only, gateway-host-only, and SDK-pricing items.

## Repo surface verified this session

| Fact | Evidence |
|---|---|
| hooks/hooks.json uses **arg-array form** (`"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/…"]`) for all 13 hook registrations | read of hooks/hooks.json |
| The PermissionRequest hook is **`type: "command"`**, not an agent-type hook | hooks.json + scripts/ai-maestro-hook.cjs case 'PermissionRequest' |
| ai-maestro-hook.cjs always prints `{}` / valid hook JSON; directory-guard emits valid JSON or nothing (abstain) | read of both scripts |
| execFile of the frozen CLI is bounded at 8s (vs 5s hooks.json timeout — CC kills first, harmless) | runHookCli() |
| No `agents/` directory; no `.mcp.json`; no `.gitattributes`/Git LFS; no TaskOutput references; no inline `!` shell blocks in skills; no `effort:` frontmatter; plugin.json declares version 3.2.6 and no user options | greps + `claude plugin validate .` |
| `claude plugin validate .` currently passes with 1 warning: root CLAUDE.md is not loaded as project context | validate run |
| 20 of 29 skills carry `allowed-tools:` pre-approvals | grep skills/*/SKILL.md |
| CI has Lint / Validate (CPV) / Test jobs; **no** `claude plugin validate` or `claude plugin eval` step | .github/workflows/ci.yml |

## Alignment table

| changelog line | version | what changed | action for this repo | file to touch | priority |
|---|---|---|---|---|---|
| 2 | 2.1.287 | Claude Mods: plugins may now modify deeper behavior; built-in mod "You should know" ships as a plugin (`/plugin enable cc-plugin-you-should-know@builtin`) | New plugin surface — investigate what Mods can register (watchers/side-agents map directly onto this plugin's fleet-monitoring role). File a research TRDD before building | design/tasks/ (new TRDD) | HIGH |
| 11 | 2.1.287 | Broken `asyncRewake` hooks now reported once instead of looping notifications | No action — plugin registers no asyncRewake hooks | — | LOW |
| 52 | 2.1.287 | Fixed SessionStart hooks from synced plugins not running in new cloud sessions | No action — upstream fix benefits this plugin's SessionStart hook | — | LOW |
| 115 | 2.1.286 | Fixed API 400 when a tool/hook returned object/number/boolean instead of text | Verified safe — both hook scripts emit protocol-correct JSON strings | scripts/ai-maestro-hook.cjs | LOW |
| 142 | 2.1.286 | Background jobs showed "done" while waiting on approval | No action — plugin's own blocked-state tracking is independent | — | LOW |
| 149 | 2.1.286 | If a project/user skill named `verify` exists, Claude is told to run it before committing (except docs/tests-only) | Opportunity: a tiny `verify` skill would make CC itself enforce the repo's verification-before-commit discipline | skills/verify/ (new) | MED |
| 154 | 2.1.286 | Plugin errors for un-loadable marketplaces now say why and how to fix | No action | — | LOW |
| 168 | 2.1.286 | Plugin installs refuse npm sources that are git repos or folders | No action — plugin distributes via git marketplace (Emasoft/ai-maestro-plugins), not npm | — | LOW |
| 171 | 2.1.286 | `/hooks` opens on one grouped list; hook detail says what kind of hook it is and where to change it | No action — UX only | — | LOW |
| 204 | 2.1.285 | `claude plugin configure <plugin>` shows/saves plugin options via stdin | Opportunity: expose the AI Maestro server address/agent name as declared user options so installs are configurable without env vars | .claude-plugin/plugin.json (user_config) | LOW |
| 226 | 2.1.285 | Installs refused when ids differ only in `.`, `-`, `@` or letter case | No action — id `ai-maestro-plugin` is unambiguous | — | LOW |
| 227 | 2.1.285 | Hooks/SDK permission callbacks saw missing plan on ExitPlanMode | No action — PermissionRequest handler reads tool_name/tool_input only | scripts/ai-maestro-hook.cjs | LOW |
| 231 | 2.1.285 | Sync hooks no longer hang while a background process they started keeps output open | Verified safe — execFile is timeout-bounded (8s); the CLI bridge resolves on process exit | scripts/ai-maestro-hook.cjs | LOW |
| 286 | 2.1.285 | Background Bash now has a timeout limit (default 30 min, max 2 h) with notification | No action — plugin's long-running sessions are server-side (tmux), not CC background Bash; but note in agent-management docs that CC background shells now die at 30 min by default | skills/ai-maestro-agents-management/references/REFERENCE.md (one line) | LOW |
| 343 | 2.1.284 | Statusline payload gains `rate_limits.spend_limit` (used_usd, limit_usd, period) on gateway spend limits | Extend ama-statusline skill: read the new spend fields from the same free payload; update description keywords for recall | skills/ama-statusline/SKILL.md | MED |
| 375–378 | 2.1.284 | `{"decision":"block"}` from Elicitation hooks now honored | No action — plugin registers no Elicitation hooks | — | LOW |
| 398 | 2.1.284 | Auto-memory neutralizes invisible characters/imitated CC markup in MEMORY.md and recalled notes | No action for CC-side; but memgrep-authored pages must continue to avoid CC-lookalike markup — already house style | scripts/memgrep/ (verify only) | LOW |
| 448, 499 | 2.1.283 | `/doctor prompt-audit` audits CLAUDE.md, skills, agents, commands for stale prompting patterns | Run `/doctor prompt-audit` against this repo; fix whatever it flags in skills/commands (stale paths, contradicting instructions) | skills/, commands/, CLAUDE.md | MED |
| 463–471 | 2.1.283 | `claude plugin validate` tightened: un-installable names fail; missing/outside `outputStyles`/`themes`/`monitors`/`lspServers` paths fail; plugins declaring no version restore at newest commit | Run validate in CI so regressions are caught; plugin.json already declares a version (3.2.6) and declares no component paths it doesn't ship | .github/workflows/ci.yml | MED |
| 484 | 2.1.283 | Auto-memory note edits no longer blocked as sensitive-file writes when started in a subdir | No action | — | LOW |
| 514, 518 | 2.1.283 | `claude plugin eval` requires git ≥ 2.31 | Note the git floor in the eval-suite action (CI runners ship git ≥ 2.31) | .github/workflows/ci.yml | LOW |
| 562 | 2.1.282 | Under managed `allowManagedPermissionRulesOnly`, skills/commands/plugin manifests no longer pre-approve their own `allowed-tools` | This plugin leans on `allowed-tools` in 20 skills; under that enterprise policy every tool call prompts. Nothing to fix in-repo (correct CC-side behavior), but document the degraded mode for fleet admins | README.md (one paragraph) | MED |
| 568 | 2.1.282 | Fixed prompt example text flashing in projects with a SessionStart hook | No action — upstream fix | — | LOW |
| 577–578 | 2.1.282 | Plugin uninstall stops (instead of deleting options/secrets) when settings still enable the plugin or the install list is unreadable | No action | — | LOW |
| 597–603 | 2.1.282 | `Skill(anthropic-skills:*)` / `Skill(claude-ai:*)` rules narrowed to synced skills; skills/commands in those namespaces no longer load | No action — plugin namespace is `ai-maestro-plugin:*`, unaffected | — | LOW |
| 636 | 2.1.281 | `claude plugin validate` now checks `.mcp.json` entries, undeclared `${user_config.*}` refs, insecure URLs | No plugin-side gap (no .mcp.json); covered once validate runs in CI | .github/workflows/ci.yml | LOW |
| 681 | 2.1.281 | `mcp_tool` hooks on blocking events wait for MCP connect | No action — no mcp_tool hooks | — | LOW |
| 688 | 2.1.281 | validate no longer flags `privacyPolicyUrl`/`supportUrl` etc. as unknown | No action | — | LOW |
| 743 | 2.1.281 | Plugin hook-failure errors name the offending plugin; validate warns on unquoted `${CLAUDE_PLUGIN_ROOT}` in **shell-form** hooks | Verified safe — all hook entries are arg-array form, so no quoting hazard. Add validate to CI to keep it that way | .github/workflows/ci.yml | MED |
| 767, 932 | 2.1.281/277 | AGENTS.md read when a project has no CLAUDE.md (now on all providers) | No action — the dev repo has CLAUDE.md; plugin skills don't read CLAUDE.md by name | — | LOW |
| 813 | 2.1.280 | `hook_execution_complete` OTel event gains hook output sizes | No action — observability only | — | LOW |
| 828 | 2.1.280 | `installed_plugins.json` keeps the install-time commit after updating from a git source that tracks a branch/tag | Release hygiene: ensure every release is tagged so pinned installs resolve deterministically (release.yml already tags; verify on next release) | .github/workflows/release.yml | LOW |
| 852 | 2.1.280 | Skills in `~/.claude/skills/` moved to `.trash/` when a manifest.json lists their names | No action | — | LOW |
| 882 | 2.1.280 | UserPromptSubmit timeout notice names the hook | No action — no UserPromptSubmit hook registered | — | LOW |
| 893 | 2.1.280 | Marketplaces whose name imitates a reserved name are refused | No action — `ai-maestro-plugins` is not a reserved name | — | LOW |
| 894 | 2.1.280 | **PermissionRequest: agent-type hooks no longer run** (error points to command/http hooks) | Verified safe — this plugin's PermissionRequest hook is `type: "command"`; it still runs. No change | hooks/hooks.json | LOW (lead resolved) |
| 935 | 2.1.277 | Line saying a background task's update is waiting while a panel is open | No action | — | LOW |
| 977 | 2.1.277 | Project skills not loading in `--worktree` sessions when `.claude/skills` is untracked | No action — plugin ships skills under `skills/`, not `.claude/skills`; note for contributors using --worktree: track any local `.claude/skills` | — | LOW |
| 1000 | 2.1.277 | Deprecated TaskOutput tool removed; `taskOutputMaxChars`/`TASK_MAX_OUTPUT_LENGTH` inert | Verified no references in repo; nothing to sweep | — | LOW |
| 1030 | 2.1.275 | `/plugin install <plugin> --marketplace <source>` offers to add the marketplace first | Docs opportunity: one-line alternative install path in README | README.md | LOW |
| 1057 | 2.1.275 | SubagentStop hooks with a specific matcher fired for every stopping subagent whose agent type was empty | Verified safe — plugin's SubagentStop has no matcher (catch-all intended) | hooks/hooks.json | LOW |
| 1076 | 2.1.275 | npm-source plugins fetched with `npm pack --ignore-scripts`, integrity-verified | No action — not npm-distributed | — | LOW |
| 1137 | 2.1.274 | Hook-driven sessions (active /goal) no longer die on "Prompt is too long" | No action | — | LOW |
| 1150 | 2.1.274 | `installed_plugins.json` no longer rewritten every startup under remote managed settings | No action | — | LOW |
| 1157, 1159 | 2.1.274 | Stop **prompt** hooks re-sending whole prompt on each block now labeled (500-char condition) | No action — plugin's Stop hook only writes state, never blocks | scripts/ai-maestro-hook.cjs | LOW |
| 1165 | 2.1.274 | Bash re-sources profile after plugin reload only when plugins' `bin/` changed | No action — plugin ships no bin/ | — | LOW |
| 1176 | 2.1.274 | Monitor notifications batched (final output + exit = one notification) | No action — plugin doesn't use Monitor; note for future watchers that notifications batch | — | LOW |
| 1186 | 2.1.273 | `"type": "sdk"` MCP entries in .mcp.json/settings/plugins/agent files skipped with a warning | No action — no .mcp.json; never add `type: sdk` entries | — | LOW |
| 1188 | 2.1.273 | Plugin/marketplace clones leave Git LFS files as pointers (`git lfs pull` to fetch) | Verified no LFS in this repo; note for the marketplace repo — never store release binaries via LFS (install-memgrep.sh already fetches from GitHub releases) | README.md (note) | LOW |
| 1235 | 2.1.273 | `x-claude-code-*` gateway hint headers (opt-in) | No action — for LLM gateway operators, not plugins | — | LOW |
| 1310 | 2.1.271 | `omitClaudeMd` agent frontmatter field: plugin subagents can run without user/project/local CLAUDE.md | No agents/ dir today. If the plugin later ships subagents (e.g. a fleet-sweeper), set `omitClaudeMd: true` where the plugin's own instructions must not be diluted | agents/ (future) | LOW |
| 1369 | 2.1.271 | Auto mode: skill/command inline `!` shell commands follow default-mode permission rules | Verified — no inline `!` blocks in any SKILL.md; keep it that way | skills/ | LOW |
| 1409, 514 | 2.1.269/283 | `claude plugin eval`: scored, reproducible eval suite (JSON + HTML) | Opportunity: build an eval suite for the plugin (hook event handling, skill triggering, command frontmatter) and wire `claude plugin eval` into CI next to validate | tests/eval/ (new), .github/workflows/ci.yml | HIGH |
| 1410 | 2.1.269 | `/output-style [name]` list/switch | No action — plugin ships no output styles | — | LOW |
| 1449 | 2.1.269 | Skill tool "Unknown skill" error names the plugin skill's full name | No action | — | LOW |
| 1460 | 2.1.269 | Managed-settings-enabled org plugins now load in headless/Desktop sessions | No action — benefits plugin users | — | LOW |
| 1545 | 2.1.268 | Plugins no longer silently skip an unchecked default monitors file / root SKILL.md | No action — every skill has SKILL.md; validate covers | — | LOW |
| 1561 | 2.1.268 | MEMORY.md truncation warning says lines cut and where | No action — CC-side | — | LOW |
| 1565 | 2.1.268 | /plugin install/enable/disable takes effect on menu close; `/reload-plugins` no longer needed | Update ama-session skill: `reload-plugins` in the AMP slash allowlist is now only for forcing a reload of already-changed plugins, not the standard post-install step | skills/ama-session/SKILL.md (one line), skills/ai-maestro-agents-management/references/REFERENCE.md | LOW |
| 1616–1623 | 2.1.267 | `effort:` frontmatter on skills/commands/subagents now honored (still ignored on effort-pinned models) | Optional: heavy skills (team-kanban, planning) could declare `effort:`; skip if unmeasured | skills/*/SKILL.md | LOW |
| 1691, 1714 | 2.1.265 | Discover/details prefer marketplace-entry metadata over plugin.json; entries with metadata only in plugin.json show blank | Verify the plugin's entry in the **marketplace repo** (Emasoft/ai-maestro-plugins) carries name/description/version so listings never render blank | Emasoft/ai-maestro-plugins marketplace.json (outside this repo) | MED |
| 1729 | 2.1.261 | `/skill-doctor`: shows unused loaded skills and their context cost | Run `/skill-doctor` in a live session with the plugin enabled; prune or fix trigger descriptions for any of the 29 skills that never fire | skills/ | MED |
| 1798 | 2.1.260 | `/reload-plugins` added to headless sessions | No action beyond 1565 note | — | LOW |
| 1801 | 2.1.260 | Gateway `desktop` policy keys `userPluginMarketplacesEnabled`/`userPluginUploadsEnabled` | No action — gateway-host config | — | LOW |
| 1868 | 2.1.259 | `claude plugin validate --json` machine-readable report | Add to CI (with `--json` for parseable output) as the same step as action above | .github/workflows/ci.yml | MED |

## Explicit no-action leads (verified not plugin-facing or verified safe)

- Background Bash 30-min cap (286): plugin's agents run server-side via tmux, not CC background shells.
- Monitor batching (1176), x-claude-code headers (1235): plugin neither uses Monitor nor operates a gateway.
- Git LFS pointers (1188): no .gitattributes/LFS anywhere in the repo.
- PermissionRequest agent-type change (894): this plugin's hook is command-type.
- hooks.json `${CLAUDE_PLUGIN_ROOT}` quoting warning (743): arg-array form, immune.
- AGENTS.md (932/767), omitClaudeMd (1310): repo has CLAUDE.md and ships no subagents.
- `claude plugin validate` current run: passes (1 cosmetic warning about root CLAUDE.md, which is dev-docs, intentional).

## TOP ACTIONS

1. Add `claude plugin validate --json .` to the CI Validate job (.github/workflows/ci.yml) so the new 2.1.281–283 validator checks (hook quoting, component paths, name rules, MCP entries) gate every PR.
2. File a research TRDD on "Claude Mods" (2.1.287, changelog line 2): the new deeper-behavior plugin surface is the natural home for the plugin's fleet-watchdog role (cf. built-in "You should know" mod).
3. Build a `claude plugin eval` suite under tests/eval/ and wire it into CI (changelog line 1409) — reproducible scoring for hook event handling and skill triggering.
4. Run `/doctor prompt-audit` (line 448) and `/skill-doctor` (line 1729) against the 29 skills + 13 commands; fix flagged stale prompting patterns and prune dead skills.
5. Extend skills/ama-statusline/SKILL.md to surface the new free `rate_limits.spend_limit` fields (used_usd/limit_usd/period, line 343) and verify the marketplace entry in Emasoft/ai-maestro-plugins carries full display metadata (lines 1691/1714).
