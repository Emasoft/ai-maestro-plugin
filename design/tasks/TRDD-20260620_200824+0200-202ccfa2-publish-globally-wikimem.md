---
trdd-id: 202ccfa2-4883-46af-9a1c-64e5305d6d0f
title: publish-globally — cross-project visibility for PROJECT-scope wikimem via memgrep
column: planned
pre-block-column: 
blocked-by: []
review-after: 2026-09-15
created: 2026-06-20T20:08:24+0200
updated: 2027-01-01T22:23:28+0100
current-owner: ai-maestro-plugin
assignee: ai-maestro-plugin
priority: 3
severity: MEDIUM
effort: L
labels: [memgrep, memory, wikimem, cross-project, privacy]
task-type: feature
parent-trdd: null
npt: []
eht: []
relevant-rules: []
release-via: publish
delivery: direct-push
target-branch: main
must-pass-tests-before-merge: true
publish-target: ai-maestro-plugins
test-requirements: [unit, integration]
audit-requirements: []
review-requirements: [human-review]
impacts: [public-api]
runtime-targets: [macos, linux]
external-refs: []
unblock-when: issue:Emasoft/ai-maestro-janitor#310 closed
blocker-probe: gh issue view 310 --repo Emasoft/ai-maestro-janitor --json state -q .state
blocker-holds-if: match:OPEN
blocker-probe-canary: match:OPEN|CLOSED
status: tasked
---

# publish-globally — cross-project visibility for PROJECT-scope wikimem via memgrep

## ⏵ STATE — READ THIS FIRST ON RESUME (authoritative; supersedes the body) — 2026-08-07

> **2026-09-24 — blockers CLOSED, feature NOT delivered.** ai-maestro-janitor#111 and #52 were
> closed COMPLETED on 2026-09-03 as "implemented differently": publish-globally normalization
> plus USER-memdir symlink create/prune on every memgrep write. VERIFIED this session: a note
> reachable only through a USER-memdir symlink is NOT returned by recall (cause unconfirmed: the
> walk skips the symlink, or scope filtering drops a target that lives in another project).
> Isolated test: one folder holding ONLY a symlink to the note prrd-golden-silver-rules, and one
> holding ONLY a copy of it; `memgrep reindex` exit 0 on both; `memgrep recall` with the note's
> own description finds the copy (2 hits) and misses the symlink (0 hits). Also observed: that
> symlink sits directly in the USER memdir root (`<USER-memdir>/<name>.md`, no per-project
> subdir, so a filename-collision risk). NOT independently verified: the code location
> memory.rs:5847-6062 (publish_globally_state, apply_publish_globally_fix, create_user_symlink,
> reconcile_user_symlink_root) and "no cross-scope realpath dedup, no foreign read-only write
> guard, no link/project resolver, no dedicated privacy regression test; privacy invariant and
> LOCAL-never-published appear met in code" all come from a local audit's source grep; "#52's
> schema/skill/rule asks are done" comes from the janitor's closing comment. `blocked-by:` still
> names the two closed issues pending the owner's decision on asking the janitor to reopen #111.
> NEXT ACTION 2026-09-25: the owner sessions chose a FRESH issue over reopening #111 —
> filed as Emasoft/ai-maestro-janitor#310 (root cause: the Rust walk does not follow
> symlinks — a symlink-only memdir indexes 0 rows; repro in that issue). #310 is now the
> live engine tracker. NOTE (review correction 2026-09-25): the `issue:...` unblock-when
> predicate is DECISION-shaped, not auto-evaluating — janitor is another repo, and
> cross-repo predicates are `decision:<who>` until a cross-repo snapshot exists —
> so the card does NOT auto-restore; a human (or a session that checks #310 and
> runs `move 202ccfa2 planned`) restores it. The `blocker-probe` is lint-only
> documentation (the doctor never executes stored probes — TRDD-U1EYWIPT); it
> satisfies BLOCKED-WITHOUT-PROBE, nothing more.

> **2026-08-25 — PARKED with `review-after: 2026-09-15`.** Janitor session verified in
> source: memgrep has the publish-globally FIELD normalization + symlink reconciliation
> (write-path half, memory.rs) but NO publish-sync verb, no link/project resolver, no
> symlink-aware recall — #111/#52 genuinely undone, horizon "weeks not days" behind the
> TRDD-437UHNFS metadata-gate drain. Do not poll; re-verify both issues after the date.

**BLOCKED, and CORE CANNOT UNBLOCK IT — the engine this card plans is no longer CORE's to
build.** The ownership inversion is NOT a new finding: the 2026-08-02 block below already
recorded it (memgrep went to the ai-maestro-janitor per `ai-maestro#106`; CORE's crate was
removed and a test prevents its return). What changed today is only the **column**.

**Why `planned` → `blocked`, overriding a deliberate choice.** A prior session kept this at
`planned` on purpose — "solely to carry the user-LOCKED design that `#52` relays" — and that
intent is sound and preserved (`pre-block-column: planned`). But `planned` is the
ready-to-start column, and this card cannot be started by its own assignee at all; its
blockers are three external issues. The kanban rule is mechanical: **`blocked` applies
whenever `blocked-by:` is non-empty**, and that field was `[]` while the body listed real
blockers — the frontmatter and the prose disagreed, and only the frontmatter is greppable.
`blocked` states the same fact the body already stated, where a board query can see it.

**Verified 2026-08-07 (authoritative verb list, not a probe):** the installed memgrep
exposes `add-atom add-lesson atom atom-page fact find find-claude-mem-ref index links lint
migrate new-page overview recall reindex validate`. **`publish-sync` is ABSENT and the
wikimem `link` verb is ABSENT** (`links` is a read-only cross-file link-graph report, a
different thing). So the engine half is genuinely NOT done.

**⚠ HOW NOT TO CHECK THIS (cost me a wrong conclusion this session):** `memgrep
publish-sync --help` prints the TOP-LEVEL help and **exits 0** for a verb that does not
exist — a fall-through, which reads exactly like success. `ai-maestro-plugin#18`'s body
documents this trap and I walked into it anyway. **Only the `Memory verbs:` list at the
foot of `memgrep --help` is authoritative.**

**What CORE still owns here:** the DESIGN below — chiefly the privacy invariant, which is
the load-bearing user requirement and must survive into whoever implements it.

**NEXT ACTION:** none runnable by CORE. Trackers, both re-verified OPEN 2026-08-21: engine
`ai-maestro-janitor#111`, coordination `ai-maestro-janitor#52`.
**Do NOT file a third issue** — the struck lines below already caused one near-duplicate.
When the engine lands, re-verify against the authoritative verb list and restore `planned`.

**`ai-maestro-plugin#18` was CLOSED as superseded 2026-08-21** and is no longer in
`blocked-by:`. It asked CORE to implement the memgrep engine, but ownership ruling
`ai-maestro#106` (closed 2026-08-02) gave memgrep to the janitor and CORE must not host it —
enforced by `tests/test_memory_protocol_components.py:30`. The 2026-08-05 reopen reasoning
("closing another party's issue on my own audit is not mine to do") no longer applies: the
issue lived on CORE's own repo, and the close was authorized this session. Its content is not
lost — the work is tracked by janitor#111/#52, and the `--help` fall-through trap it documented
is restated in this card's own warning above.

**Goal:** let a PROJECT-scope wikimem note opt into being visible from EVERY project
(solves "many Claudes want some project memories accessible globally"), with **zero
path-or-id leakage into any committed/pushed file**, and keeping the note editable ONLY
by its owning project.

**🔒 PRIVACY INVARIANT (user, 2026-06-20 — load-bearing):** the ONLY change committed to
the git-tracked PROJECT file is the bare boolean `publish-globally: true`. **No slug, no
id, no path** — not the dashed-CWD slug, not even the `owner/repo` — is ever written to a
committed/pushed artifact. Every path/id needed for resolution is DERIVED machine-locally
at sync time and lives ONLY in the machine-local USER memdir (never committed).

**Design LOCKED (user-approved 2026-06-20):**
- **D1 link origin (boolean-only committed):** committed frontmatter carries ONLY
  `publish-globally: true`. The owning project's slug (`owner/repo`) is DERIVED at
  `publish-sync` time from the project's git remote (machine-local), used ONLY for the
  machine-local `published/<slug>/` subdir name + as a query handle, and NEVER committed.
  Link resolution rides the symlink's **realpath** to the owning project's memdir. (This
  SUPERSEDES the earlier "store `project: <stable-id>` in frontmatter" idea — see
  SUPERSEDED below.)
- **D2 publish form:** a LIVE **symlink** at `<USER-memdir>/published/<slug>/<name>.md`
  → realpath of the real PROJECT file. `<slug>` = fs-safe `owner__repo` derived at sync.
  `memgrep publish-sync` creates/refreshes/prunes (danglers + de-published).
- **D3 discoverability** ("hard to find") — OUT OF SCOPE here; SEPARATE janitor issue.
- **EDIT-AUTHORITY caveat (user):** a globally-published note is **read-only from any
  foreign project**. Editable ONLY by (a) the owning project's Claude, (b) the janitor in
  the owning project's context. Enforced three ways — see §4.

**SUPERSEDED — do NOT carry forward:**
- ✗ "store `project: <stable-id>` (owner/repo) in the committed frontmatter" — REJECTED
  (user, 2026-06-20): any committed slug/id is unwanted. Committed state = boolean only;
  slug derived machine-locally at sync. The `project:`/`link:` QUERY syntax still exists,
  but its slug is the machine-local published-subdir name, not a committed field.

> ## ⚠ PREMISE INVERTED 2026-08-02 — this card cannot be worked HERE as written
>
> The cross-repo split below is **backwards as of `Emasoft/ai-maestro#106`**: the
> **ai-maestro-janitor owns memgrep**, and CORE's `scripts/memgrep/` was removed
> (`6cceb62`). So "all ENGINE work here" now routes every Rust change to a repo that
> ships no crate, and the NEXT ACTION says to read a directory that no longer exists.
>
> Under `how-to-fix-issues-of-other-projects.md` — the very rule this card cites — the
> engine work is now **PROJECT B work** and must NOT be done from this session. This
> card's options are: move it to the janitor, or reduce it to a coordination issue
> filed there. Either way the Rust half does not belong to CORE any more.
>
> Left `planned` rather than cancelled: the *goal* (cross-project visibility for
> PROJECT-scope wikimem) is untouched by the ruling — only the ownership of the code
> that would implement it changed.

**Cross-repo split (HARD constraint — `how-to-fix-issues-of-other-projects.md`):**
~~- THIS repo (`ai-maestro-plugin`) HOSTS memgrep (`scripts/memgrep/`) → all ENGINE work here.~~
**SUPERSEDED — the janitor hosts memgrep; CORE hosts none.**
- `ai-maestro-janitor` owns the wikimem schema doc, the write/update skills, the
  heartbeat, the recall-protocol rule, **and now the engine itself**.

~~**NEXT ACTION:** Phase 1 — read `scripts/memgrep/` to map CLI dispatch, frontmatter parser,
recall walk, link handling; implement §3.~~ **Not runnable here — that path is gone.**
~~**NEXT ACTION:** decide whether this card moves to the janitor or becomes a coordination
issue on it.~~ **DECIDED AND EXECUTED — verified 2026-08-05: both issues already exist and are
OPEN.** Coordination: `Emasoft/ai-maestro-janitor#52` (confirmed as this card's child — janitor
`#62` names itself "split from TRDD-202ccfa2 / #52"). Engine: `Emasoft/ai-maestro-janitor#111`.

**NEXT ACTION:** nothing is runnable in CORE. Track those two issues. Do **NOT** file a third
coordination issue — the stale action line above caused one near-duplicate already, which is
why it is struck rather than deleted. Do NOT start Rust work here (`how-to-fix-issues-of-other-projects.md`).
This card stays `planned` solely to carry the user-LOCKED design (D1/D2 + the privacy
invariant) that `#52` relays; close it when `#111` ships, or supersede it if the janitor
lands a different design.

**Load-bearing facts / gotchas:**
- USER memdir = `~/.claude/plugins/data/ai-maestro-janitor-ai-maestro-plugins/memory/`
  (machine-local, never git-pushed → a symlink + a derived slug subdir there leak nothing).
- PROJECT memdir = `<repo>/.claude/project/memory/` (git-tracked + PUSHED → only the bare
  `publish-globally: true` boolean may be added).
- memgrep must FOLLOW symlinks during the recall walk (verify the Rust walker default —
  likely `follow_links(true)` only for the USER memdir).
- Dedup: inside the OWNING project a published note appears as PROJECT (real) AND USER
  (symlink) — dedup by realpath.
- No git remote → derive slug from PRRD `project-id`, else dir basename, else a realpath
  hash. All machine-local; still never committed.

**Durable artifacts to read before acting:** this TRDD; `scripts/memgrep/README.md`
(renamed from `SKILL.md` on 2026-07-27 — it never had frontmatter, so it was never a
loadable skill);
`~/.claude/rules/markdown-memory-recall.md` (scope model + roots).

---
*(2026-09-24 note moved to the top of the STATE block.)*

## 1. Problem

Two fleet-wide complaints:
- **A — discoverability:** "the memory system is not easily discoverable." (→ separate
  janitor issue; not designed here.)
- **B — cross-project reach:** Claudes want certain PROJECT-scope memories visible from
  ALL projects. Today PROJECT memory is recalled only within its own repo.

This TRDD designs **B**: an opt-in `publish-globally` flag surfacing a PROJECT note in the
USER scope (visible everywhere), single-source-of-truth, owning-project-only edits, and
**no committed path/id leakage**.

## 2. User proposal (verbatim intent) + refinements

User: a frontmatter flag `publish-globally: true|false`; when true a **symlink** is
auto-created in the plugin's USER-scope memory folder; links keep working because memgrep
can resolve a linked file by the project slug — example
`memgrep project:<slug> link:<relpath>#<memory-id>`.

Refinements accepted by the user (2026-06-20):
- **No slug/id/path committed** — committed change is the bare boolean only; the slug is
  derived machine-locally at sync from the git remote (🔒 PRIVACY INVARIANT above).
- Link resolution primarily via the **symlink realpath**; the `project:`/`link:` query
  slug is the machine-local published-subdir handle.
- Filename collisions across projects handled by a per-project `published/<slug>/` subtree.
- Symlink (live), not copy.

## 3. memgrep engine spec (THIS repo — `scripts/memgrep/`)

1. **Frontmatter:** parse the bare boolean `publish-globally`. (No `project:` field is read
   from committed frontmatter — the slug is derived, not stored.)
2. **`memgrep publish-sync <project-memdir> [--user-memdir <dir>]`:**
   - scan `<project-memdir>` for `publish-globally: true`;
   - derive the owning slug machine-locally: `git -C <project-root> remote get-url origin`
     → `owner/repo` → fs-safe `owner__repo`; fallbacks: PRRD `project-id` → dir basename →
     realpath hash (all machine-local, none committed);
   - create/refresh symlink `<user-memdir>/published/<slug>/<name>.md` → realpath of the
     source note;
   - PRUNE symlinks under `published/<slug>/` whose source is gone or no longer
     `publish-globally: true` (dangling / de-published);
   - idempotent; print created/refreshed/pruned counts.
3. **Link / project resolution (query handle = machine-local published-subdir slug):**
   - `memgrep link <slug>:<note-name-or-relpath>#<memory-id>` → resolve within the owning
     project's memdir located via the symlink **realpath**; return the target note (+ the
     `[^memory-id]` lesson if given).
   - Accept the user's `memgrep project:<slug> link:<relpath>#<id>` spelling as an alias.
   - The slug here is the LOCAL `published/<slug>/` name — never sourced from committed data.
4. **Recall:** follow symlinks under the USER memdir so published notes are recalled
   everywhere; **dedup by realpath** (owning project must not see the note twice). Mark
   USER-scope entries whose realpath is OUTSIDE the current project as **foreign/published**.
5. **Read-only guard (edit-authority §4):** recall/print tags a foreign published note
   read-only; any memgrep write-ish path refuses to mutate a symlinked-foreign note (realpath
   outside the current project root).

## 4. EDIT-AUTHORITY invariant (user caveat, 2026-06-20)

Editable ONLY by (a) the owning project's Claude, (b) the janitor in the owning project's
context. Read-only from any foreign project. Enforced:
1. **Cross-project rule (already binding):** the symlink's real target is project A's
   git-tracked file; editing it from project B is editing another project's tree —
   forbidden by `~/.claude/rules/how-to-fix-issues-of-other-projects.md`.
2. **Recall-protocol rule (janitor, to add):** "published-foreign notes are read-only
   here — recall only."
3. **memgrep mechanical guard:** refuse write/update on a foreign symlinked note.

## 5. Cross-repo split + coordination

| Part | Owner | Vehicle |
|---|---|---|
| `publish-sync`, `link`/`project:` resolver, symlink-aware recall + dedup, foreign read-only guard, derive-slug-from-git-remote, bare-boolean frontmatter read | THIS repo (memgrep) | implement here (Phase 1) |
| `publish-globally` (bare boolean) in the wikimem frontmatter schema (`wikimem-model.md`) — and explicitly NO committed slug/id | ai-maestro-janitor | coordination issue (Phase 2) |
| `/janitor-memory-write` + `-update`: offer/set the flag (with a privacy WARN), then call `memgrep publish-sync` | ai-maestro-janitor | coordination issue |
| heartbeat: periodic `memgrep publish-sync` across project memdirs (the "automatic" part) | ai-maestro-janitor | coordination issue |
| recall-protocol rule: document the feature + 🔒 privacy invariant + edit-authority + read-only-foreign | ai-maestro-janitor | coordination issue |
| scope-leak detector: published content is now globally visible (wider blast radius) | ai-maestro-janitor | coordination issue |
| discoverability (complaint A) | ai-maestro-janitor | SEPARATE issue |

## 6. Phased plan

- **Phase 1 (this repo, code):** explore `scripts/memgrep/`; implement §3.1–§3.5; unit +
  integration tests (publish-sync create/refresh/prune; slug-derivation incl. no-remote
  fallbacks; link resolution; recall dedup; foreign read-only guard; **assert nothing but
  the boolean is written to the source file**); update memgrep docs for the new verbs.
  Commit. (Await user "go" before Rust.)
- **Phase 2 (coordination):** file the janitor coordination issue (§5 janitor items + §4
  invariant + 🔒 privacy invariant); self-identify per R22/G1.2 — and never write a bare
  `@<name>` in the issue body (G1.2: it pages a real GitHub user).
- **Phase 3:** file the SEPARATE discoverability issue on the janitor (complaint A). ✅ FILED 2026-06-24 — `Emasoft/ai-maestro-janitor#62` (independent of the gated Phase 1 build; raises the concern + landscape + candidate gaps for the janitor to scope).

## 7. Derived tasks / risks

- Verify memgrep's recall walker follows symlinks (Rust `ignore`/`walkdir` default does NOT
  follow — needs `follow_links(true)` for the USER memdir walk only).
- Dedup correctness (realpath key) so the owning project doesn't double-count.
- Dangling-symlink prune every sync (repo moved/deleted, note de-published).
- **Privacy regression guard (load-bearing):** a test must assert `publish-sync` writes
  NOTHING but the boolean back to the source, and that no derived slug/path is persisted
  anywhere git-tracked. The slug lives only under the USER memdir.
- No-git-remote projects: slug falls back to PRRD project-id → basename → realpath hash
  (all machine-local; USER scope is machine-local anyway).
- Security: `publish-globally: true` widens content exposure to all projects; the write
  skill must WARN on set; the scope-leak detector still applies (wider blast radius). Never
  auto-publish; opt-in only.
- LOCAL-scope notes are NOT publishable (machine-private) — `publish-sync` ignores anything
  outside a PROJECT memdir.

## Approval log

- 2027-01-01T22:23:22+0100 — column → planned. ai-maestro-janitor#310 is closed and its fix shipped in janitor v3.6.2 Cleared blocked-by (--clear-blocker override).

## STATE 2027-01-01 (authoritative, newer than the STATE block above)

- The engine blocker is gone: ai-maestro-janitor#310 was closed on 2026-10-06, fixed in janitor v3.6.2 (per the janitor's closing comment: recall follows file symlinks, dedups by realpath, and write verbs refuse a symlinked page). Not re-tested from this project. NEXT: check with the installed memgrep which parts of the design are still missing (the 2026-09-24 audit listed the per-project folder under published/ and a link or project resolver), then close this card or file the rest on the janitor.
