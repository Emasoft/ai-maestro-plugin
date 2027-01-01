# Claude Mods surface research — can ai-maestro-plugin's watchdog roles become Mods?

> **Status 2027-01-01.** The NO-GO below was tied to Claude Code 2.1.285 and to an API then days
> old. Both reasons have expired. Recheck the API pages before deciding; the role-by-role mapping
> in the assessment is the part to reuse.
>
> Moved here on 2027-01-01 from `reports/claude-mods-research/20261004_134047+0200-claude-mods-surface-research.md`,
> the path that the archived card TRDD-F8A6A872 cites.

Date: 2026-10-04 · Requester: ai-maestro-plugin · Researcher: guide agent (docs-fetched, quotes verbatim)

Primary sources:
- Changelog: https://code.claude.com/docs/en/changelog.md
- Mods overview: https://code.claude.com/docs/en/plugins/mods/overview
- Mods events: https://code.claude.com/docs/en/plugins/mods/events
- Mods API: https://code.claude.com/docs/en/plugins/mods/api
- Mods admin: https://code.claude.com/docs/en/plugins/mods/admin
- Plugins overview: https://code.claude.com/docs/en/plugins

---

## Q1. What can a Mod register that a plugin could not before?

**Finding.** A "mod" is a plugin component called a **hooks module**: JavaScript/TypeScript event handlers that run *inside Claude Code's own process*, as functions, rather than as external shell commands like settings hooks. From the plugins overview:

> "**A hooks module**: hooks written as JavaScript functions, which can also draw panes and add commands. A plugin that has one is called a mod"

The mods overview states the capability delta explicitly:

> "Settings hooks, skills, status lines, and MCP servers work from outside Claude Code: each one runs a script, or gives Claude text or tools. A mod runs inside Claude Code, so it can do things they can't:"

The four new capabilities:

> "* **Draw an interface you can use**: a pane beside the transcript or a band above the prompt, with tabs, buttons, and text fields."
> "* **Redraw Claude Code's own interface**: replace or restyle parts Claude Code draws itself, such as a tool call's row, the spinner, or the dialog Claude asks questions in."
> "* **Step into a tool call or a request**: for example, hold a tool call while you ask the user a question, answer it without running the tool, or send one request to a different model."
> "* **Run your own code on a command**: a `/command` that runs your function at once, with no Claude turn, even while Claude is working."

Event surface a mod can register on (events page): `tool.call`, `tool.check`, `prompt.submit`, `prompt.section`, `prompt.context`, `skill.prompt`, `turn.start`, `turn.step`, `turn.complete`, `session.start`, `command.run`, `session.receive`, `session.send`, `session.append`, `ui.render`, `plugin.register`, plus every settings-hook event as `classic.<HookName>` (e.g. `classic.Stop`, `classic.SessionEnd`). Quote:

> "'classic.*' matches every settings hook event. '*' matches every event except the telemetry events"

Handlers form a middleware chain and can **observe, rewrite, or answer** each event:

> "Your hook runs before Claude Code acts, so it can observe the event, rewrite it, or answer it in Claude Code's place."

Watchers / side agents are directly supported — background timers plus model calls:

> "Work that outlives one event, such as checking on something once a minute, runs on a timer you start from `session.start`. ... The timer's callback runs outside any event, so it keeps running between turns and doesn't start one."

> "`$.model.complete` sends one prompt to a model with your session's credentials and resolves to the reply. ... `$.model.fork({ prompt })` asks one question over the current conversation instead, with the same model and system prompt, so the Claude API serves most of it from the prompt cache."

And a background job can even start a Claude turn itself:

> "When a background job finds something that needs Claude's attention, it can start a turn by submitting a prompt with `$.prompt.submit({ text })`. Claude reads the text after a sentence that names your mod as the sender."

Source: https://code.claude.com/docs/en/plugins/mods/overview , https://code.claude.com/docs/en/plugins/mods/events , https://code.claude.com/docs/en/plugins/mods/api

## Q2. How does a Mod ship — same plugin.json, new manifest key, separate package?

**Finding.** A mod is **not** a separate package format: it is an ordinary plugin (same `.claude-plugin/plugin.json` manifest, same marketplace distribution) plus a `hooks/` directory containing `hooks.json` (pointer) and the hooks module (JS/TS code). File layout, quoted verbatim:

> "A mod is a plugin whose code registers event handlers, called hooks. ... A small mod has three files:
> ```text
> first-mod/
> ├── .claude-plugin/
> │   └── plugin.json
> └── hooks/
>     ├── hooks.json
>     └── register.js
> ```"

Distribution is unchanged:

> "A mod installs as a plugin, from a marketplace. Give the plugin's name, an `@`, and the marketplace's name. ... `/plugin install token-chart@your-org`"

> "Mods, settings hooks, skills, and MCP servers overlap. ... A plugin can hold all of them, so a mod can ship in the same plugin as a skill and an MCP server."

So ai-maestro-plugin could add a hooks module to its existing plugin; no new package, no new manifest key beyond what `hooks.json` already points to (the docs say "hooks.json: points to your code file"). Sample mods ship at https://github.com/anthropics/claude-code-playground/tree/main/claude-code/mods ; built-in mod sources are public at https://github.com/anthropics/claude-code/tree/main/mods .

Source: https://code.claude.com/docs/en/plugins/mods/overview

## Q3. Permissions model — what does enabling a Mod grant, and what does the enable flow look like?

**Finding.** The docs are blunt: a mod runs **unsandboxed, as the user, inside Claude Code**, and can see and change everything in the session. From the overview's trust section, quoted verbatim:

> "Once it loads, a mod can:
> * **Act on your machine as you**: read and write files anywhere your user account can, start programs, and make network requests
> * **Read your secrets**: environment variables and settings files, including an API key you keep in either
> * **See your session**: every prompt you send and every tool call Claude makes
> * **Change your session**: rewrite a prompt or a tool call, submit a prompt as if you had typed it, or send a message to another of your sessions
> * **Act without asking you**: approve a tool call before you're asked
> * **Spend your usage**: call a model on your plan or API key
> Mods aren't sandboxed. If you turn on sandboxing, the sandbox isolates the Bash commands Claude runs, and a process that a mod starts runs outside it."

One hard limit:

> "A mod can restyle much of Claude Code's interface, but not the permission prompt. It can't change what a prompt shows you."

Enable flow: mods are **on by default**; a mod-bearing plugin is enabled like any plugin (`/plugin enable <name>@<marketplace>` — exactly the flow the changelog gives for the built-in "You should know": `/plugin enable cc-plugin-you-should-know@builtin`). Pre-install audit:

> "Before you install a mod, you can list which events it handles and what it asks Claude Code to do ... run `claude plugin validate` on the plugin's directory ... The `hooks:` and `calls:` lines in the output list the events the mod handles and what it asks Claude Code to do."

Deny rules can still hold (unless the org relaxes it): "a user's mod can't approve a call that a `deny` rule refuses" (admin page, where the guard loads). Network policy covers `$.http.fetch`; `$.process.run` programs reach the network as the user.

Source: https://code.claude.com/docs/en/plugins/mods/overview , https://code.claude.com/docs/en/plugins/mods/admin

## Q4. Compatibility — non-first-party / community / third-party mods?

**Finding.** The mod surface is **open to any plugin developer**, not first-party-gated. Evidence: sample mods are published for third parties to load, "Ask Claude for a mod" exists for users to author their own, and org docs discuss user-installed mods from arbitrary marketplaces:

> "**Mods are on.** A user can install a plugin that contains a mod from any marketplace your plugin settings allow, or load one from a directory with `--plugin-dir`."

> "Anthropic shares sample mods in the `claude-code/mods` directory of the `claude-code-playground` repository. Each one is a complete plugin."

The only gates are (a) version 2.1.287+, (b) ordinary plugin/marketplace controls an org may impose (`allowManagedModsOnly`, `allowManagedHooksOnly`, `disableSideloadFlags`, marketplace allowlists), and (c) a first-instance trust prompt:

> "In an interactive session in a directory the user hasn't trusted yet, no mod loads until they answer the trust prompt."

Note the "You should know" mod's enablement note "(for first-party sessions with telemetry on)" is a property of that *particular built-in mod* (it consumes telemetry), not a restriction of the mod surface. A dedicated docs page for cc-plugin-you-should-know itself does not exist in the docs index (verified against https://code.claude.com/docs/llms.txt — no "you-should-know" page); the changelog entry and the built-in-mods table are the entire first-party documentation.

Source: https://code.claude.com/docs/en/plugins/mods/admin , https://code.claude.com/docs/en/plugins/mods/overview

## Q5. Installed-version compatibility — is the surface available in 2.1.285?

**Finding.** **No — the user's 2.1.285 cannot run mods.** The overview states the requirement plainly:

> "Mods require Claude Code v2.1.287 or later, and they're on by default. In your shell, run `claude --version` to check, and update Claude Code if yours is older."

The changelog confirms 2.1.287 (October 1, 2026) is the introduction version, with mod fixes landing in 2.1.288 (Oct 2) and 2.1.289 (Oct 3):

> "* Added Claude Mods: plugins may now modify deeper behavior" (2.1.287)
> "* Fixed installed mods not loading in the first session after an upgrade" (2.1.289)

The early-access env var is dead weight on any version ≥ 2.1.287: "Claude Code v2.1.287 and later ignores it" (`CLAUDE_CODE_ENABLE_FUNCTION_HOOKS`). Practical implication for ai-maestro-plugin: shipping a hooks module into the plugin would make the plugin's mod component silently inert on 2.1.285–2.1.286 clients (the plugin's other components still load; the docs note `disableAllHooks`-style switches "stop a mod and leave the rest of its plugin in place").

Source: https://code.claude.com/docs/en/plugins/mods/overview , https://code.claude.com/docs/en/changelog.md

---

## Assessment (5 paragraphs)

**What Mods would add over the plugin's current surface.** ai-maestro-plugin's watchdog roles today work as skills, agents, and settings hooks — all outside Claude Code's process, none able to draw UI, none able to interpose on a live tool call or turn, and none able to run persistent in-process timers. A mod adds exactly the three primitives a fleet-watchdog wants: (1) `$.clock.every` background timers that run between turns, (2) `$.model.complete`/`$.model.fork` for cheap judgment calls (the "quicksilver-style" triage the janitor does), and (3) `$.ui.status` / `$.ui.toast` / panes to surface findings without hijacking the transcript. It also adds `tool.check` (approve/deny before the permission prompt) and `tool.call` middleware (observe every call, including subagents').

**Fleet-watchdog session monitoring → strongest fit.** A hooks module registered on `session.start` could start a `$.clock.every` patrol that reads `$.session.messages()`, calls `$.model.complete` to rank drift/burn signals, and surfaces them via `$.ui.status` or a pane — the janitor heartbeat, but in-process, per-session, and with zero shell round-trips. `turn.complete` with `e.usage` gives per-turn token accounting natively (replacing transcript-scraping in `janitor-token-report`), and `turn.step` exposes `cache_read_input_tokens`/`cache_creation_input_tokens` directly. This maps almost 1:1 onto the existing janitor-token-report and drift detectors, and is the clearest "Mods make this better" case.

**AMP inter-agent notifications → partial fit, with overlap.** Mods already have a native cross-session messaging primitive: `$.session.send` / `session.receive` — "the same delivery the SendMessage tool makes". An AMP-via-mod could observe and route messages in-process (`session.receive` can `{ consumed }` a message before Claude reads it), which the plugin's file-inbox AMP cannot do. But it duplicates what the plugin already ships, and `session.receive` interposition only matters if the value is interception, not delivery. Worth building only if interception (hold-for-approval, content-based routing) is the goal; otherwise the existing AMP stays.

**Directory guard → good fit for the deny/guard path.** A mod is the native way to do what the plugin's directory-guard does with PreToolUse hooks: `tool.call` / `tool.check` middleware with a `.catch` fail-closed handler gives deny with a reason Claude reads, hold-and-ask via `$.ui.ask`, and audit logging of every `fs.write`/`process.run` by *any other mod* — a supervision surface settings hooks have no equivalent for. Note the precedence trap: where the built-in `sec-default` guard loads, deny rules win over a user-installed mod's approvals, so a guard mod adds on top of, not instead of, permission rules.

**Recommendation: NO-GO for now.** The mod surface requires Claude Code 2.1.287+ while the user runs 2.1.285, the API is two patch releases old with stability fixes still landing (2.1.288/2.1.289 are nearly all mod-render/worker fixes), and the plugin's watchdog value is already delivered by its settings hooks — ship the hooks module as a follow-up once the fleet is on 2.1.289+ and the surface has a couple of months of settling, and say so in the plugin's docs meanwhile.

