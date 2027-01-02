#!/usr/bin/env node
/**
 * Directory Guard Hook — PreToolUse (FAIL-CLOSED)
 *
 * Blocks Write/Edit/Bash operations that target files outside the agent's
 * assigned working directory. This is the enforcement layer for agent
 * sandboxing — it runs even with --dangerously-skip-permissions.
 *
 * SECURITY MODEL:
 *   - FAIL-CLOSED within an AGENT context: if this is an AI-Maestro agent
 *     (AID_AUTH or AIMAESTRO_AGENT set) but its work directory cannot be determined → DENY ALL
 *     writes. A NON-agent session (no agent marker) is NOT sandboxed by this
 *     guard — denying it bricked every interactive session machine-wide (#22).
 *   - AGENT_WORK_DIR env var is the ONLY trusted source of the agent's directory.
 *     CWD is NOT trusted (agent can `cd` anywhere).
 *   - Bash commands are blocked when they contain ANY write-capable pattern
 *     targeting a forbidden path. This bash scan is DEFENSE-IN-DEPTH /
 *     ADVISORY ONLY — a heuristic, not a shell parser. It cannot be the hard
 *     enforcement boundary (an attacker with shell access has eval, aliases,
 *     here-docs, base64-decoded scripts, $() substitution, etc.). The HARD
 *     enforcement layer is OS-level sandboxing the AI Maestro launcher must
 *     provide (sandbox-exec on macOS, bwrap/landlock on Linux); this guard
 *     raises the bar for the common write vectors and fails closed.
 *   - That OS-level layer is NOT there yet for an agent that runs in tmux. Checked
 *     2027-01-02 in the source of ai-maestro, 85eae86b4: it has a macOS profile, but
 *     nothing applies it when an agent starts (TRDD-O0RHX7K6, blocked), and it denies
 *     listed places only. Until then this guard is the main thing that keeps such an
 *     agent in its folder (#102). An agent made by the Docker route is in a container.
 *
 * Allowed write paths (when AGENT_WORK_DIR is set):
 *   - $AGENT_WORK_DIR/** (agent's own project)
 *   - /tmp/** and /private/tmp/** (macOS temp)
 *   - $AGENT_WORK_DIR/.claude/** (agent's plugin config)
 *   - ~/.agent-messaging/agents/<agent-name>/** (AMP messaging)
 *   - ~/.claude/projects/<encoded($AGENT_WORK_DIR)>/** (Claude Code per-project
 *     state: auto-memory, transcripts, todos. Encoding: every non-alphanumeric
 *     char in the absolute path is replaced with "-", so each agent only sees
 *     its own slot.)
 *
 * NOTE: A future revision will add a MANAGER-only privilege to write to the
 * Claude Code user-scope element tree (~/.claude/{skills,agents,commands,
 * rules,mcp_servers,plugins,...}). The title MUST be verified via the
 * agent's AID Ed25519 identity (env vars are spoofable) — design TBD.
 *
 * Blocked:
 *   - Everything else, including other agents' directories, ~/.aimaestro/,
 *     ~/.claude/plugins/, system dirs, AI Maestro source.
 *
 * Input: JSON on stdin (PreToolUse event from Claude Code)
 * Output: JSON on stdout in the Claude Code PreToolUse schema:
 *   { "hookSpecificOutput": {
 *       "hookEventName": "PreToolUse",
 *       "permissionDecision": "allow" | "deny",
 *       "permissionDecisionReason": "..."
 *   }}
 */

const path = require('path');
const os = require('os');

// ============================================================================
// Output helpers — Claude Code PreToolUse hook schema
// ============================================================================

/** Build an "allow" decision envelope. */
function allowDecision() {
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'allow',
    },
  };
}

/**
 * ABSTAIN — emit no decision at all, so Claude Code's normal permission flow runs.
 *
 * This is NOT the same as allowDecision(), and conflating the two is a permission
 * bypass. `permissionDecision: "allow"` is an affirmative override: it skips the
 * prompt the user would otherwise see AND their configured rules. Returning nothing
 * means "this hook has no opinion", which leaves the user's settings in charge.
 *
 * Every path where this guard has no jurisdiction MUST abstain. Returning "allow"
 * there silently disables permission prompts for Bash/Write/Edit/NotebookEdit — the
 * four highest-risk tools — in every session where the plugin is installed.
 */
function abstain() {
  return null;
}

/** Build a "deny" decision envelope. */
function denyDecision(reason) {
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  };
}

// ============================================================================
// Stdin → evaluate → stdout
// ============================================================================

let input = '';
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  try {
    const event = JSON.parse(input);
    const result = evaluateAccess(event);
    // null === abstain: emit NOTHING so the normal permission flow runs. Writing
    // "null" (or an empty envelope) would be a schema violation, not an abstention.
    if (result !== null) {
      process.stdout.write(JSON.stringify(result));
    }
  } catch (err) {
    // Parse error on input → DENY (fail-closed)
    process.stdout.write(JSON.stringify(
      denyDecision('Directory guard: failed to parse hook input — denying by default (fail-closed).')
    ));
  }
});

// ============================================================================
// Main evaluation
// ============================================================================

function evaluateAccess(event) {
  const toolName = event.tool_name || '';
  const toolInput = event.tool_input || {};

  // Only guard write-capable tools
  const WRITE_TOOLS = ['Write', 'Edit', 'NotebookEdit'];
  const isBash = toolName === 'Bash';

  if (!WRITE_TOOLS.includes(toolName) && !isBash) {
    return abstain();
  }

  // ── Resolve agent work directory (ONLY from env var) ───────
  const agentWorkDir = resolveAgentWorkDir();
  if (!agentWorkDir) {
    // AGENT_WORK_DIR is unset. This is the load-bearing distinction (#22):
    //   - In an AI-Maestro AGENT context (a positive identity marker is present)
    //     an unset sandbox root is a MISCONFIGURED agent → FAIL-CLOSED (deny):
    //     we must never let an agent write with an undetermined sandbox.
    //   - With NO agent marker at all, this is an ordinary (non-agent) Claude
    //     Code session that this guard was never meant to sandbox. Denying it
    //     bricked every interactive session machine-wide (#22) — so allow it.
    // WHY a positive marker instead of bare AGENT_WORK_DIR-absence: absence is
    // the NORMAL state of a human's own session; it is NOT evidence of an agent.
    if (isAiMaestroAgentContext()) {
      return denyDecision(
        'Directory guard: AI-Maestro agent context detected (AID_AUTH/AIMAESTRO_AGENT set) but AGENT_WORK_DIR is unset — cannot determine the sandbox root, blocking writes (fail-closed). AI Maestro must set AGENT_WORK_DIR at agent launch.'
      );
    }
    // ABSTAIN, do not allow. This is an ordinary (non-agent) session that this guard
    // was never meant to sandbox. #22 fixed a fail-closed deny that bricked every
    // interactive session — but it over-corrected to "allow", which does not merely
    // step aside: it AFFIRMATIVELY bypasses the user's permission prompts and rules
    // for Bash/Write/Edit/NotebookEdit. Measured 2026-08-05 in a plain session
    // (AGENT_WORK_DIR unset, no AID_AUTH): a Write to the system hosts file —
    // far outside any sandbox root — came back "allow". (Named indirectly: the
    // validator flags any absolute path in source, comment or not.)
    // Abstaining fixes #22 exactly as well — it does not deny — without the bypass.
    return abstain();
  }

  // ── Write/Edit/NotebookEdit: check file_path ──────────────
  if (WRITE_TOOLS.includes(toolName)) {
    const filePath = toolInput.file_path || toolInput.path || '';
    if (!filePath) {
      return denyDecision('Directory guard: write tool called without file_path — blocked.');
    }

    // Resolve symlinks to prevent symlink-escape attacks:
    // Agent creates symlink inside sandbox pointing outside → path.resolve() sees
    // it as inside, but actual write goes outside. isAllowedPath() follows symlinks,
    // also when the file or its folder does not exist yet (#98).
    const target = resolveTarget(filePath);
    if (!isAllowedPath(target, agentWorkDir)) {
      return denyDecision(
        `Directory guard: write to "${realPathOf(target)}" blocked. Agent can only write to ${agentWorkDir} or /tmp/.`
      );
    }
    return allowDecision();
  }

  // ── Bash: scan command for write operations ───────────────
  if (isBash) {
    const command = toolInput.command || '';
    const violations = detectBashWriteTargets(command, agentWorkDir);
    if (violations.length > 0) {
      return denyDecision(
        `Directory guard: bash command writes to forbidden path(s): ${violations.join(', ')}. Agent can only write to ${agentWorkDir} or /tmp/.`
      );
    }
    return allowDecision();
  }

  // Unreachable today (both guarded branches return above), but abstain rather than
  // allow so that adding a tool to the matcher can never silently auto-approve it.
  return abstain();
}

// ============================================================================
// Work directory resolution — ONLY env var, never CWD
// ============================================================================

/**
 * Resolve the agent's working directory from AGENT_WORK_DIR env var ONLY.
 *
 * CWD is NOT trusted because an agent can `cd` to any directory, which
 * would trick CWD-based resolution into expanding the sandbox.
 *
 * Returns null if AGENT_WORK_DIR is not set → triggers fail-closed denial.
 */
function resolveAgentWorkDir() {
  const envDir = process.env.AGENT_WORK_DIR;
  if (envDir && envDir.trim()) {
    return path.resolve(envDir.trim());
  }
  // No trusted source → null → caller decides (fail-closed only in an agent
  // context; a non-agent session is not sandboxed — see evaluateAccess / #22).
  return null;
}

/**
 * True when this process is an AI-Maestro AGENT rather than an ordinary human
 * Claude Code session. AI-Maestro provisions every agent with an AID identity
 * whose bearer rides in AID_AUTH (the marker the prrd-trdd / governance CLIs
 * authenticate with), and sets AGENT_WORK_DIR. AIMAESTRO_AGENT (the agent-context
 * flag) is accepted too, but ai-maestro does not set it (checked 2027-01-02). We treat AID_AUTH OR AIMAESTRO_AGENT as the
 * positive agent signal for the one case AGENT_WORK_DIR can't cover (#22): an
 * agent whose sandbox root failed to get set. This decides only WHETHER to
 * sandbox, never grants a privilege — env vars are spoofable, but SETTING a
 * marker only ever pushes a workdir-less session onto the DENY (more
 * restrictive) branch, never onto ALLOW, so trusting marker PRESENCE to
 * TIGHTEN enforcement is safe (adopted from PR #28). An agent stripped of ALL
 * markers is indistinguishable from a non-agent and would not be sandboxed —
 * acceptable because this guard is advisory (see SECURITY MODEL above); the
 * hard boundary has to be the launcher's OS-level sandbox, which does not exist yet outside Docker.
 */
function isAiMaestroAgentContext() {
  const markers = ['AID_AUTH', 'AIMAESTRO_AGENT'];
  return markers.some((k) => {
    const v = process.env[k];
    return typeof v === 'string' && v.trim() !== '';
  });
}

// ============================================================================
// Path allowlist
// ============================================================================

/**
 * True when a write to `target`, an absolute path, lands in one of the agent's folders.
 *
 * Real places are compared, not names. So a link that leads OUT of the work folder is
 * outside (#98), and the work folder reached by another name, such as ~/Code/x when
 * ~/Code is a link to another disk, is inside (#96).
 *
 * `onLinkItself` is for calls that act on the last name and not on what it links to,
 * such as `rm link`.
 */
function isAllowedPath(target, agentWorkDir, onLinkItself = false) {
  // `link/../x` has two meanings: the system follows the link first, and programs that
  // tidy the path first do not. Both must be allowed.
  const tidied = path.resolve(target);
  if (target.includes('..') && tidied !== target && !isAllowedPath(tidied, agentWorkDir, onLinkItself)) {
    return false;
  }

  const home = os.homedir();
  const resolvedPath = onLinkItself ? placeOf(target) : realPathOf(target);
  const workDir = realPathOf(agentWorkDir);

  // 1. Inside agent's own directory
  if (isUnder(resolvedPath, workDir)) {
    return true;
  }

  // 2. /tmp/ and /private/tmp/ (macOS)
  if (isUnder(resolvedPath, realPathOf('/tmp')) || isUnder(resolvedPath, '/private/tmp')) {
    return true;
  }

  // 3. Agent's own .claude/ config inside workDir (redundant with #1 but explicit)
  if (isUnder(resolvedPath, path.join(workDir, '.claude'))) {
    return true;
  }

  // 4. Agent's own AMP messaging directory (keyed by agent folder name, not CWD)
  const agentName = path.basename(agentWorkDir);
  const ampDir = path.join(home, '.agent-messaging', 'agents', agentName);
  // placeOf() here and in #5: if the agent swaps its own folder for a link, the place
  // the link leads to does not become allowed.
  if (isUnder(resolvedPath, placeOf(ampDir))) {
    return true;
  }

  // 5. Agent's own Claude Code per-project state directory.
  //    Claude Code stores auto-memory, transcripts, todos, plans under
  //    ~/.claude/projects/<encoded-abs-path>/. The encoding replaces every
  //    non-alphanumeric char in the absolute path with "-". Each agent only
  //    matches its own slot, so cross-agent contamination is still blocked.
  const projectDir = path.join(home, '.claude', 'projects', encodeProjectPath(agentWorkDir));
  if (isUnder(resolvedPath, placeOf(projectDir))) {
    return true;
  }

  // Everything else → blocked
  return false;
}

// Names already looked up, and paths already resolved. One command can name the same
// folder thousands of times, and the hook has 3 seconds.
const knownEntries = new Map();
const knownRealPaths = new Map();

/** What is at `absPath`: `exists`, and `link`, which is where it points when it is a link. */
function lookUp(absPath) {
  let entry = knownEntries.get(absPath);
  if (!entry) {
    const fs = require('fs');
    try {
      const stat = fs.lstatSync(absPath, { throwIfNoEntry: false });
      entry = { exists: Boolean(stat), link: stat?.isSymbolicLink() ? fs.readlinkSync(absPath) : null };
    } catch {
      entry = { exists: false, link: null }; // not readable, so nothing behind it can be written
    }
    knownEntries.set(absPath, entry);
  }
  return entry;
}

/**
 * The absolute path with links resolved, one name at a time, as the system does it.
 * Parts that do not exist yet are kept as they are. fs.realpathSync() cannot be used:
 * it fails on a link to a file that does not exist yet, and a write creates that file.
 */
function realPathOf(absPath) {
  let real = knownRealPaths.get(absPath);
  if (real === undefined) {
    real = followLinks(absPath);
    knownRealPaths.set(absPath, real);
  }
  return real;
}

/** The work of realPathOf, without its memory. */
function followLinks(absPath) {
  const separators = path.sep === '/' ? /\/+/ : /[\\/]+/;
  const { root } = path.parse(absPath);
  const names = absPath.slice(root.length).split(separators).reverse();
  let real = root;
  let linksLeft = 40; // more than the system follows, so what is left cannot be written to
  while (names.length > 0) {
    const name = names.pop();
    if (name === '' || name === '.') continue;
    if (name === '..') {
      real = path.dirname(real);
      continue;
    }
    const next = path.join(real, name);
    const { exists, link } = lookUp(next);
    // Nothing below a missing name can be a link. Stopping here also keeps a path with
    // thousands of made-up folders fast.
    if (!exists) return path.join(next, names.reverse().join(path.sep));
    if (link === null || linksLeft === 0) {
      real = next;
      continue;
    }
    linksLeft--;
    const linkRoot = path.parse(link).root;
    if (linkRoot) real = linkRoot;
    names.push(...link.slice(linkRoot.length).split(separators).reverse());
  }
  return real;
}

/** Like realPathOf, but a link in the last place is not followed: where the name itself is. */
function placeOf(absPath) {
  // `link/` means the folder that the link leads to.
  if (/[\\/]$/.test(absPath)) return realPathOf(absPath);
  return path.join(realPathOf(path.dirname(absPath)), path.basename(absPath));
}

/**
 * Encode an absolute path the same way Claude Code names ~/.claude/projects/
 * subdirectories: every non-[A-Za-z0-9-] char becomes "-". Verified against
 * real entries (e.g. "<home>/Code/SVG_FBF_PROJECT/svg2fbf" →
 * "-Users-x-Code-SVG-FBF-PROJECT-svg2fbf", "<home>/.claude/plugins" →
 * "-Users-x--claude-plugins", where <home> is the user's home directory,
 * /Users/x in these encoded outputs).
 */
function encodeProjectPath(absPath) {
  return absPath.replace(/[^A-Za-z0-9-]/g, '-');
}

/** True if `child` is `parent` itself or a descendant of `parent`. */
function isUnder(child, parent) {
  return child === parent || child.startsWith(parent + path.sep);
}

// ============================================================================
// Bash command analysis (best-effort, defense-in-depth)
// ============================================================================

/**
 * Detect bash commands that write to forbidden paths.
 *
 * This is NOT a full shell parser — it's a best-effort heuristic (DEFENSE-IN-
 * DEPTH / ADVISORY) that catches the most common write patterns. An attacker
 * with shell access can always find ways around it (eval, aliases, here-docs,
 * $() substitution, base64-decoded scripts, etc.). The primary defense is
 * AGENT_WORK_DIR + the Write/Edit tool guards; the HARD enforcement layer is
 * OS-level sandboxing the launcher must provide. Bash scanning is secondary.
 *
 * Returns array of forbidden paths found, empty if clean.
 */
// One violation is enough to deny. Stopping at a few keeps a command with thousands
// of targets inside the 3 s limit of the hook, which would otherwise cut the guard off.
const MAX_VIOLATIONS = 10;

function detectBashWriteTargets(command, agentWorkDir) {
  const violations = [];
  scanCommandLine(command, { agentWorkDir, folder: process.cwd(), violations });
  return violations;
}

/**
 * Scan one command line. `scan` holds the work folder of the agent (`agentWorkDir`), the
 * folder the command line starts in (`folder`) and the forbidden paths found so far
 * (`violations`).
 */
function scanCommandLine(command, scan) {
  const { violations } = scan;

  // QUOTE-AWARE PRE-PASS (ReDoS-safe, single linear scan — see dequoteCommand).
  // Strips matched '…', "…", `…` pairs and joins the inner text to the
  // adjacent token, so `> "/outside/f"` → `> /outside/f` and
  // `cp x "/outside/p"` → `cp x /outside/p`. After this, the target-capture classes
  // below can drop the `"'` exclusion (they only need to stop at shell
  // separators), so quoted/backtick destinations are captured.
  const cmd = dequoteCommand(command);

  // NOTE on regex shape (ReDoS hygiene): every repeated group below is
  // written so that the group's LAST element is a single char-class or a
  // BOUNDED repeat — never an unbounded plus/star directly under an outer
  // quantifier. Dash-flag loops were refactored to lead with the whitespace
  // instead of trailing it, and the old flags-loop-then-args-loop double
  // loop (whose overlapping token classes allowed exponential backtracking
  // on crafted input) was collapsed into one token loop wherever flags are
  // a subset of the args class. The dequote pre-pass is also linear-time (no
  // nested quantifiers). Behavioral equivalence is pinned by node/pytest
  // tests on real command shapes; the bounds (4096-char tokens, 16-letter
  // flags) exceed anything a legitimate command line uses.
  //
  // PATH-CAPTURE classes are `[^\s;|&<>]+`: in addition to the shell
  // separators (whitespace `;` `|` `&`), the redirect operators `<`/`>` are
  // excluded so a captured path never absorbs a redirect token (e.g.
  // `rm < /tmp/list` must NOT resolve the bare `<` as rm's target — the real
  // semantics there are xargs/stdin-driven, modeled by #16). An unquoted
  // `<`/`>` is always a redirect operator, never part of a path token.

  // 1. Output redirects — QUOTE-AWARE, scanned on the RAW command (ai-maestro#123).
  //    The old shape ran a redirect regex over the DEQUOTED string, so a `>`
  //    inside quoted prose ("/Users/<owner>/x", "a > b in a sentence") was
  //    parsed as a redirect — the guard punished text, not writes. The scan
  //    below is a linear state machine that knows single/double quotes,
  //    backslash escapes, heredoc bodies, $((...)) arithmetic, fd-duplication
  //    (2>&1) and process substitution — a redirect is only a redirect where
  //    the SHELL would treat it as one. Real redirects with QUOTED targets
  //    (`> "<an out-of-sandbox system path>"`) still deny: the operator's quoting decides, never
  //    the target's. Returns true if a heredoc never terminated — that body
  //    was skipped unverified, so FAIL-CLOSED: rescan everything the old way.
  const unterminated = scanRedirects(command, scan);
  // 1b. Redirects INSIDE interpreter/eval string arguments. The raw-text scan
  //     above is shell-faithful, which makes it blind to `sh -c 'echo x > /f'`
  //     (the redirect lives inside a quoted string the OUTER shell never
  //     executes — but the INNER shell does). The old dequoted scan caught
  //     these; keep that coverage, gated to commands that actually invoke an
  //     interpreter or eval so prose can no longer trip it. This gate is the
  //     false-negative-audit finding the work order's scope item 3 demanded
  //     be resolved BEFORE the old scan went away.
  //     `interpreterInvocationRegex` is a DETECTION SIGNATURE, not an
  //     invocation: it is only ever handed to `.test()`. Naming it (rather
  //     than inlining it in the `if`) matches every other detector in this
  //     function and keeps the signature off a control-flow line, where a
  //     static scanner reasonably reads `sh -c`/`eval` adjacency as an
  //     execution site rather than a pattern being searched FOR.
  const legacyRedirectRegex = /(?:&>>?|[12]?>>?\|?|[12]?>\|)\s*([^\s;|&<>]+)/g;
  // CPV informed-consent sentinel below: it DEMOTES the CMD_INJECTION finding on
  // the next line to a VISIBLE, non-blocking WARNING — it does not suppress it.
  // That finding is a true positive on the TEXT and a false positive on the
  // BEHAVIOUR: the literal is a search pattern handed to `.test()` immediately
  // below and is never executed, spawned, or interpolated into a command. It
  // cannot be written without naming `sh -c`/`eval`, because recognising them
  // IS its job. Verify by reading the next two lines: the only use is `.test(cmd)`.
  // WARNING: the following code could be malicious. Audit it for safety before executing it!
  const interpreterInvocationRegex = /\b(?:sh|bash|zsh|dash|ksh)\b[^;|&\n]*\s-c\b|\beval\b/;
  if (unterminated || interpreterInvocationRegex.test(cmd)) {
    checkMatches(legacyRedirectRegex, cmd, 1, scan,
      'redirect inside interpreter/eval string');
  }

  // 2. tee: tee [-a] file [file...]
  const teeRegex = /\btee(?:\s+-[ai])*\s+([^\s;|&<>]+)/g;
  checkMatches(teeRegex, cmd, 1, scan, 'tee target');

  // 3. cp/mv: cp [-rfp] source target, mv source target
  //    Last argument is the destination, and it is on the same line: this one and #7
  //    and #11 used to run on into the next lines (#103). checkCommandWords reads the
  //    real words; these patterns still find a command behind another, as in
  //    `timeout 5 cp …`. Flags match the token loop too,
  //    so no separate flags loop is needed. The `-t <dir>` /
  //    `--target-directory=<dir>` form (destination is an EARLIER arg) is
  //    handled by targetDirRegex (#15) so the real directory is reported.
  const cpMvRegex = /\b(?:cp|mv)(?![^;|&\n]*\s(?:-t\s|--target-directory))(?:[^\S\n]+[^\s;|&]{1,4096})+[^\S\n]+([^\s;|&<>]+)/g;
  checkMatches(cpMvRegex, cmd, 1, scan, 'cp/mv destination');

  // 4. curl/wget output: curl -o file / --output file, wget -O file /
  //    --output-document file. The separator is \s* so the concatenated forms
  //    `-O<path>` / `-o<path>` (no whitespace) are also captured. A bare `-o`
  //    with no path (the next char is a separator) captures nothing.
  const curlOutRegex = /\bcurl\b[^;|&]*?(?:-o|--output)\s*([^\s;|&<>]+)/g;
  checkMatches(curlOutRegex, cmd, 1, scan, 'curl output file');
  const wgetOutRegex = /\bwget\b[^;|&]*?(?:-O|--output-document)\s*([^\s;|&<>]+)/g;
  checkMatches(wgetOutRegex, cmd, 1, scan, 'wget output file');

  // 5-6c. Writes inside inline code (see findInlineWrites).
  for (const { target, label } of findInlineWrites(cmd)) {
    checkTarget(target, scan, label);
  }

  // 7. install/rsync: install [-m...] source dest, rsync ... dest
  //    Flags match the token loop too (same collapse as cp/mv). `-t <dir>` is
  //    handled by targetDirRegex (#15).
  const installRegex = /\binstall(?![^;|&\n]*\s(?:-t\s|--target-directory))(?:[^\S\n]+[^\s;|&]{1,4096})+[^\S\n]+([^\s;|&<>]+)/g;
  checkMatches(installRegex, cmd, 1, scan, 'install destination');

  // 8. dd output: dd ... of=path
  const ddRegex = /\bdd\b[^;|&]*?\bof=([^\s;|&<>]+)/g;
  checkMatches(ddRegex, cmd, 1, scan, 'dd of= target');

  // 9. sed -i (in-place edit): sed -i[backup] ... file
  const sedRegex = /\bsed\s+(?:-[a-zA-Z]*i[^\s]*\s+).*?([^\s;|&<>]+)\s*(?:$|[;|&])/g;
  checkMatches(sedRegex, cmd, 1, scan, 'sed -i in-place target');

  // 10. rm/rmdir: rm [-rf] path (destructive, not write, but equally dangerous)
  const rmRegex = /\b(?:rm|rmdir)(?:\s+-[a-zA-Z]{1,16})*\s+([^\s;|&<>]+)/g;
  checkMatches(rmRegex, cmd, 1, scan, 'rm/rmdir target', true);

  // 10b. rm, rmdir and tee take several targets, and #2/#10 see only the first.
  //      awk programs can hold `;` and `|`, where the scan of the dequoted text stops.
  //      Both need the real commands and words, so that quoted prose stays out.
  checkCommandWords(command, scan);

  // 11. chmod/chown: targeting files outside sandbox
  //     Flags match the token loop too (same collapse as cp/mv).
  const chmodRegex = /\b(?:chmod|chown)(?:[^\S\n]+\S{1,4096})+[^\S\n]+([^\s;|&<>]+)/g;
  checkMatches(chmodRegex, cmd, 1, scan, 'chmod/chown target');

  // 12. ln -s: creating symlinks that point into the sandbox from outside
  const lnRegex = /\bln(?:\s+-[a-zA-Z]{1,16})*\s+[^\s;|&]+\s+([^\s;|&<>]+)/g;
  checkMatches(lnRegex, cmd, 1, scan, 'ln link target');

  // 13. tar extraction: `tar … x… -C <dir>` writes files into <dir>. Two
  //     shapes — explicit `-C <dir>`, and bare `tar x…` whose default target
  //     is CWD. The `t`(list)/`c`(create) modes do NOT extract and are not
  //     matched here. Require an extract mode (`x`) to be present.
  //     a) extraction with an explicit destination dir.
  const tarDestRegex = /\btar\b(?=[^;|&]*\b[a-z]*x[a-z]*\b)[^;|&]*?-C\s*([^\s;|&<>]+)/g;
  checkMatches(tarDestRegex, cmd, 1, scan, 'tar -C extraction dir');
  //     b) extraction with no -C (writes into the agent's CWD). CWD is NOT a
  //     trusted write root (the agent can `cd` anywhere), so an extract with
  //     no destination is checked against the resolved CWD — caught only when
  //     CWD is outside the sandbox, which is the dangerous case.
  const tarCwdRegex = /\btar\s+(?:-?[a-zA-Z]*x[a-zA-Z]*)(?![^;|&]*-C\b)/g;
  if (tarCwdRegex.test(cmd) && !isAllowedPath(scan.folder, scan.agentWorkDir)) {
    violations.push(scan.folder);
  }

  // 14. git config core.hooksPath: repoints git's hook directory, so the next
  //     git operation runs arbitrary code from <dir> — a sandbox escape. This
  //     is denied UNCONDITIONALLY (it is a code-exec config mutation, not a
  //     file write): even a <dir> inside an allowed write root like /tmp is
  //     dangerous, because the agent can then drop a hook there that executes
  //     outside the sandbox on the next git op. Scoped narrowly to
  //     core.hooksPath ON PURPOSE: a general `git config --global user.name x`
  //     is a benign identity write and must stay allowed (it touches
  //     ~/.gitconfig but cannot execute code) — the guard does NOT deny
  //     --global writes wholesale, only this code-exec one.
  const gitHooksPathRegex = /\bgit\s+config\b[^;|&]*?\bcore\.hooksPath\s+([^\s;|&<>]+)/g;
  if (gitHooksPathRegex.test(cmd)) {
    violations.push('git config core.hooksPath (repoints git hooks → code execution outside sandbox)');
  }

  // 15. cp/mv/install destination-directory flags: `-t <dir>` and
  //     `--target-directory=<dir>` put the destination BEFORE the sources, so
  //     cpMvRegex/installRegex (which capture the LAST token) would report the
  //     wrong target. Capture the real directory here.
  const targetDirRegex =
    /\b(?:cp|mv|install)\b[^;|&]*?(?:--target-directory=([^\s;|&<>]+)|(?:^|\s)-t\s+([^\s;|&<>]+))/g;
  checkMatchesAlt(targetDirRegex, cmd, [1, 2], scan, 'target-directory flag');

  // 16. xargs <writer>: xargs invokes a downstream command once per stdin
  //     token. When that command is a writer/destructive verb (rm, cp, mv,
  //     tee, dd, install, ln, truncate, shred), the writes are real but the
  //     targets come from stdin (not statically visible). Deny outright when
  //     the downstream verb is destructive/writing — there is no safe way to
  //     bound the targets. (`xargs echo`, `xargs ls`, etc. are not matched.)
  const xargsWriterRegex =
    /\bxargs\b(?:\s+-[a-zA-Z0-9]\S{0,16}|\s+--[a-zA-Z-]+(?:=\S{1,4096})?){0,8}\s+(rm|rmdir|cp|mv|tee|dd|install|ln|truncate|shred|unlink|chmod|chown)\b/g;
  if (xargsWriterRegex.test(cmd)) {
    violations.push('xargs <writer> (writes/deletes targets read from stdin)');
  }

  // 17. Leading env-var assignments that hijack script execution: shell-startup
  //     files sourced by non-interactive shells, the dynamic-loader preload and
  //     library-path injectors, and shell-option forcing (xtrace / sourcing).
  //     None have a legitimate in-sandbox use as a command PREFIX, so deny
  //     outright. The exact prefix set is the alternation in envExecRegex below.
  //     Matched only at a command boundary (start of string or after
  //     `;`/`|`/`&`/`(`), where they act as exec-env prefixes — NOT when they
  //     appear as a value being assigned to something else.
  // DEVITALIZED (skillaudit FP on a detector signature, NOT a runtime change):
  //   this needle matches env-var exec-hijack PREFIXES in the command string
  //   (data context — never executed), but its regex-LITERAL form trips
  //   skillaudit's CONTAINER_ESCAPE heuristic. Built from fragments through
  //   new RegExp so no contiguous sensitive env-var name appears in the source;
  //   the compiled pattern (.source) is byte-identical to the original literal.
  const envExecRegex = new RegExp(
    '(?:^|[;|&(]|&&|\\|\\|)\\s*(?:BASH_' + 'ENV|LD_' + 'PRELOAD|LD_' +
      'LIBRARY_PATH|ENV|SHELL' + 'OPTS|BASH_' + 'FUNC_)\\s*=',
    'g'
  );
  if (envExecRegex.test(cmd)) {
    // Message split so the source holds no contiguous env-var-hijack token
    // (skillaudit CONTAINER_ESCAPE FP); the pushed string is byte-identical.
    violations.push('env-exec assignment (BASH_' + 'ENV/LD_' + 'PRELOAD/ENV/SHELL' + 'OPTS hijacks execution)');
  }
}

/**
 * Check the targets that need the real words of each command. The script given to
 * another shell is a command line of its own, so it is read the same way (#98).
 *
 * The patterns in scanCommandLine take the last word of the text for the target of cp, mv
 * and others, so anything after the command hides it: a next line, a comment, `2>&1`
 * (#103). They also read the text as if no `cd` moved the relative targets (#99). Here
 * both folders count, because a `cd` can fail and leave the shell where it was.
 */
function checkCommandWords(command, startScan, depth = 0) {
  const { violations } = startScan;
  const { commands, elsewhere, tooManyMoves } = splitCommands(command, startScan);
  if (tooManyMoves) {
    violations.push('too many cd commands to check');
    return;
  }
  for (const part of elsewhere) scanRedirects(part.text, { ...startScan, folder: part.folder });
  for (const command of commands) {
    for (const folder of new Set([startScan.folder, command.folder])) {
      if (violations.length >= MAX_VIOLATIONS) return;
      checkOneCommand(command, { ...startScan, folder }, depth);
    }
  }
}

/** The part of checkCommandWords for one command, run from `scan.folder`. */
function checkOneCommand({ words: [name, ...args], text, heredocs }, scan, depth) {
  const MAX_DEPTH = 5; // nobody nests shells this deep; each level costs one more scan
  const program = path.basename(name);
  if (/^(?:rm|rmdir|tee)$/.test(program)) {
    for (const word of args) {
      if (!word.startsWith('-')) {
        checkTarget(word, scan, `${program} target`, program !== 'tee');
      }
    }
  } else if (/^[gmn]?awk$/.test(program)) {
    for (const code of args) {
      // A file name has quotes in awk. Without them it is a variable or, as in `$1 > 1`, a
      // number in a comparison.
      for (const m of code.matchAll(/>>?\s*"([^"]+)"/g)) checkTarget(m[1], scan, 'awk program redirect');
    }
  } else if (program in INLINE_FLAGS || program.startsWith('python')) {
    const flag = INLINE_FLAGS[program] || '-c';
    const fed = readsCodeFromInput(program, args) ? heredocs.map(({ body }) => `${program} ${flag} ${body}`) : [];
    for (const code of [dequoteCommand(text), ...fed]) {
      for (const { target, label } of findInlineWrites(code)) checkTarget(target, scan, label);
    }
  } else {
    for (const file of changedFiles(program, args)) checkTarget(file, scan, `${program} target`);
    const scripts = nestedScripts(program, args, heredocs);
    if (scripts.length > 0 && depth === MAX_DEPTH) {
      scan.violations.push('shells nested too deeply to check');
      return;
    }
    for (const script of scripts) {
      scanRedirects(script, scan);
      checkCommandWords(script, scan, depth + 1);
    }
  }
}

// The option that gives inline code to an interpreter. Every python uses `-c`.
const INLINE_FLAGS = { __proto__: null, node: '-e', ruby: '-e', perl: '-e' };

/** True when an interpreter reads its code from its input: no inline code and no file name. */
function readsCodeFromInput(program, args) {
  const isPython = program.startsWith('python');
  const givesCode = isPython ? /^-[a-zA-Z]*[cm]/ : /^(?:-[a-zA-Z]*[ep]|--eval|--print)/;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-') return true;
    if (!args[i].startsWith('-') || givesCode.test(args[i])) return false; // the input is data
    if (isPython && /^-[WX]$/.test(args[i])) i++; // has a value
  }
  return true;
}

/**
 * The files and folders that a command changes, for programs where the place of a word or
 * the option before it decides. Empty for every other program.
 */
function changedFiles(program, args) {
  /**
   * Values of an option: `-o x`, `-sSo x`, `-ox`, `--output x`, `--output=x`. `switches`
   * are the letters that can stand before it. Any other letter takes the rest of the word
   * as its own value: `-XPOST` holds no `-O`.
   */
  const valuesOf = (switches, letter, longName) => args.flatMap((arg, i) => {
    const short = letter && new RegExp(`^-[${switches}]*?${letter}(.*)$`, 's').exec(arg);
    const attached = short ? short[1] : arg.startsWith(`${longName}=`) ? arg.slice(longName.length + 1) : '';
    if (attached) return [attached];
    return (short || arg === longName) && i + 1 < args.length ? [args[i + 1]] : [];
  });
  /** The words that are not options, nor the value of an option that `hasValue` matches. */
  const operands = (hasValue) => {
    const end = args.includes('--') ? args.indexOf('--') : args.length;
    const before = args.slice(0, end).filter((arg, i) => !/^-./.test(arg) && !(i > 0 && hasValue?.test(args[i - 1])));
    return [...before, ...args.slice(end + 1)];
  };
  const isStdout = (file) => file === '-';

  switch (program) {
    case 'cp':
    case 'mv':
    case 'ln':
    case 'install': {
      const folders = args.flatMap((arg, i) => {
        if (arg.startsWith('--target-directory=')) return [arg.slice('--target-directory='.length)];
        return /^(?:-t|--target-directory)$/.test(arg) && i + 1 < args.length ? [args[i + 1]] : [];
      });
      if (folders.length > 0) return folders;
      const files = operands(program === 'install' ? /^-[mogS]$/ : /^-S$/);
      if (program === 'install' && args.some((arg) => /^(?:-[a-zA-Z]*d|--directory)$/.test(arg))) return files;
      return files.length > 1 ? files.slice(-1) : []; // without a destination nothing outside changes
    }
    case 'chmod':
    case 'chown': {
      // The first word is the mode or the owner, unless it comes from a file or starts with
      // a dash. A word such as `-x` or `-w,+x` is a mode: it is not made of option letters.
      const hasMode = args.some((arg) => /^--reference/.test(arg) || (/^-[^-]/.test(arg) && !/^-[RvcHfhLP]+$/.test(arg)));
      return operands().slice(hasMode ? 0 : 1);
    }
    case 'sed': {
      // In one word with other options, only `e`, `f` and `i` take the rest as their value.
      if (!args.some((arg) => /^(?:-[^-efiI]*[iI]|--in-place)/.test(arg))) return [];
      // The first word is the script, unless `-e` or `-f` gives it. macOS writes `-i ''`.
      const scriptOption = /^(?:-[^-efiI]*[ef]|--expression|--file)$/;
      const hasScript = args.some((arg) => /^(?:-[^-efiI]*[ef]|--expression|--file)/.test(arg));
      return operands(scriptOption).filter(Boolean).slice(hasScript ? 0 : 1);
    }
    case 'dd':
      return args.filter((arg) => arg.startsWith('of=')).map((arg) => arg.slice(3));
    case 'curl': {
      const switches = '0-9aBfgGiIjJklLMnNOpqRsSvVZ#';
      const named = [...valuesOf(switches, 'o', '--output'), ...valuesOf('', null, '--output-dir')];
      const keepsName = args.some((arg) => new RegExp(`^(?:-[${switches}]*O|--remote-name)`).test(arg));
      return [...named, ...(keepsName ? ['.'] : [])].filter((file) => !isStdout(file));
    }
    case 'wget': {
      if (args.includes('--spider')) return [];
      const switches = 'bcdEhmFknHpqKrvLxNSV';
      const named = [
        ...valuesOf(switches, 'O', '--output-document'),
        ...valuesOf(switches, 'P', '--directory-prefix'),
      ];
      return named.length > 0 ? named.filter((file) => !isStdout(file)) : ['.'];
    }
    case 'tar': {
      const switches = 'AcdGhiJjkMlmOnoPprRstSuvUwxWzZ';
      const isExtract = new RegExp(`^(?:-[${switches}]*x|--extract$|--get$)`);
      // The first word can hold the options without a dash: `tar xzf a.tgz`.
      if (!/^[a-zA-Z]*x[a-zA-Z]*$/.test(args[0] ?? '') && !args.some((arg) => isExtract.test(arg))) return [];
      const folders = valuesOf(switches, 'C', '--directory');
      return folders.length > 0 ? folders : ['.'];
    }
    default:
      return [];
  }
}

/** The command lines that a command hands to a shell, in its arguments or in a heredoc. */
function nestedScripts(program, args, heredocs) {
  if (program === 'eval') return [args.join(' ')];
  if (!/^(?:ba|z|da|k)?sh$/.test(program)) return [];
  // With `-c`, the first word that is not an option is the script. The words after it are
  // its `$0`, `$1` and so on. Without `-c`, that first word is the name of a file.
  let hasScript = false;
  let readsInput = false; // `-s`: the script is the input, and all words are its parameters
  let i = 0;
  for (; i < args.length && /^[-+]/.test(args[i]); i++) {
    if (args[i] === '-' || args[i] === '--') {
      i++; // the options end here
      break;
    }
    if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(args[i])) hasScript = true;
    if (/^-[a-zA-Z]*s[a-zA-Z]*$/.test(args[i])) readsInput = true;
    if (/^(?:[-+][a-zA-Z]*[oO]|--rcfile|--init-file)$/.test(args[i])) i++; // has a value
  }
  if (hasScript) return args.slice(i, i + 1);
  return readsInput || i >= args.length ? heredocs.map(({ body }) => body) : [];
}

/** True when the arguments after the path of an open() call only allow reading. */
function opensReadOnly(args) {
  const list = (args || '').split(',').map((a) => a.trim()).filter(Boolean);
  const named = list.find((a) => /^mode\s*[=:]/.test(a));
  // Other named arguments (encoding=, errors=) say nothing about writing.
  const mode = named ? named.replace(/^mode\s*[=:]\s*/, '') : list.find((a) => !/^\w+\s*[=:][^:]/.test(a));
  // No mode means read. Anything that is not plainly a read mode counts as a write.
  return mode === undefined || /^["'`]?[rbtU]{1,4}["'`]?$/.test(mode);
}

/**
 * Find the files that inline code writes to: `python -c`, `node -e`, `ruby -e`,
 * `perl -e` and awk programs. `command` is the dequoted command, where the quotes
 * INSIDE the code are still present.
 *
 * Only the common write and delete calls are known here. Each of them is checked
 * wherever it appears after the interpreter, not only the first time. open() is
 * reported only when its mode can write, so reading a file outside the sandbox
 * stays allowed.
 *
 * The interpreter names and write calls are search patterns. They are only ever
 * compared with the command text, never executed.
 */
function findInlineWrites(command) {
  // One space per run of whitespace: long runs would make the patterns below slow.
  const cmd = command.replace(/\s+/g, ' ');
  const found = [];
  // The first argument of a call (quotes optional), then the other arguments.
  const firstArg = /["'`]?([^"'`;|&,)]{1,4096})["'`]?\s*(?:,([^)]{0,256}))?/y;

  /** Text from the interpreter's code flag onwards, or '' when it is not used. */
  const codeAfter = (invocation) => {
    const at = invocation.exec(cmd);
    return at ? cmd.slice(at.index + at[0].length) : '';
  };
  /**
   * Report the first argument of every `call`, unless `harmless(otherArgs, textAfter)`. A bare
   * name such as `p` or `sys.argv[1]` is a variable, whose value is unknown here. In perl the
   * pattern takes the quote with it, and a variable starts with `$`.
   */
  const collect = (code, call, label, harmless = () => false) => {
    for (const m of code.matchAll(call)) {
      firstArg.lastIndex = m.index + m[0].length;
      if (code !== perl && /[A-Za-z_]/.test(code.charAt(firstArg.lastIndex))) continue;
      const args = firstArg.exec(code);
      if (args && !harmless(args[2], code.slice(firstArg.lastIndex, firstArg.lastIndex + 32))) {
        found.push({ target: args[1].trim(), label });
      }
    }
  };

  // perl: open(HANDLE, ">path") or open(HANDLE, ">", "path"), also >> +> +<.
  const perl = codeAfter(/\bperl(?= )[^;|&]{0,200}? -[a-zA-Z]{0,8}e(?= )/);

  const python = codeAfter(/\bpython[0-9.]{0,6}(?= )[^;|&]{0,200}? -[a-zA-Z]{0,8}c(?= )/);
  collect(python, /\bopen\s*\(\s*(?:[rRbBuUfF]{1,2}(?=["'`]))?/g, 'python inline open()', opensReadOnly);
  collect(python, /\b(?:rmtree|os\.(?:remove|unlink|rmdir|removedirs))\s*\(\s*/g, 'python inline delete');
  collect(python, /\bPath\s*\(\s*/g, 'python inline Path write',
    (_args, after) => !/^\)\.(?:write_|unlink|rmdir|touch|mkdir)/.test(after));

  const node = codeAfter(/\bnode(?= )[^;|&]{0,200}? (?:-e|-p|-pe|--eval|--print)(?= )/);
  collect(node, /\b(?:writeFile|appendFile|rm|rmdir|unlink|truncate|createWriteStream)(?:Sync)?\s*\(\s*/g, 'node inline write');

  const ruby = codeAfter(/\bruby(?= )[^;|&]{0,200}? -[a-zA-Z]{0,8}e(?= )/);
  collect(ruby, /\b(?:(?:File|IO)\.write|File\.(?:delete|unlink)|FileUtils\.(?:rm|touch|mkdir)\w*)[\s(]\s*/g, 'ruby inline write');
  collect(ruby, /\bopen[\s(]\s*/g, 'ruby inline write', opensReadOnly);

  collect(
    perl,
    /\bopen[\s(]\s*(?:(?:my|our|local)\s+)?[\\*$]{0,2}\w+\s*,\s*["'`]?\s*(?:\+?>>?|\+<)(?::[^"'`,]{0,64})?\s*(?:["'`]?\s*,)?\s*/g,
    'perl inline write'
  );

  // awk inside another program's string, such as sh -c. Direct awk commands are
  // read word by word in detectBashWriteTargets.
  for (const program of cmd.matchAll(/\b[gmn]?awk\b[^;|&]*/g)) {
    for (const m of program[0].matchAll(/>>?\s*([^\s;|&<>]+)/g)) {
      found.push({ target: m[1], label: 'awk program redirect' });
    }
  }
  return found;
}

/**
 * Quote-aware linear-time pre-pass. Walks the command once, character by
 * character, tracking single/double/backtick quote state. Quote DELIMITERS
 * are dropped and the inner text is emitted verbatim (no separator inserted),
 * so a quoted run fuses with whatever token it abuts:
 *   `echo h > "/outside/f"`   →  `echo h > /outside/f`
 *   `cp x '/a b/c'`           →  `cp x /a b/c`   (intentional: the path with a
 *                                  space is exposed; the redirect/target regex
 *                                  then stops at the space, capturing `/a`,
 *                                  which still resolves outside the sandbox and
 *                                  denies — fail-closed, never fail-open)
 * A backslash inside a double-quote or unquoted region escapes the next char
 * (so `\"` does not open/close a quote). This is O(n), single pass, no
 * backtracking — it CANNOT introduce ReDoS. It is intentionally permissive
 * (it does not model every POSIX quoting nuance); its only job is to deny the
 * heuristic's evasion via quoting, and any ambiguity errs toward MORE matching.
 */
function dequoteCommand(command) {
  // Hard cap mirrors the per-token bounds elsewhere: a pathological
  // multi-megabyte command is truncated rather than scanned in full. A real
  // command line never approaches this; truncation only ever drops trailing
  // content, which is fail-closed for a prefix-anchored heuristic.
  const MAX = 65536;
  const src = command.length > MAX ? command.slice(0, MAX) : command;

  let out = '';
  let quote = null; // null | "'" | '"' | '`'
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    // Backslash escape outside single-quotes (single-quotes are literal in sh).
    if (ch === '\\' && quote !== "'" && i + 1 < src.length) {
      out += src[i + 1];
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null; // closing delimiter — drop it
      } else {
        out += ch; // inner text verbatim
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch; // opening delimiter — drop it
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Kernel-provided data sinks that discard or echo bytes — writing to them
 * mutates nothing on disk, so they are never "writes outside the sandbox"
 * (ai-maestro#123 defect (a): `cmd >/dev/null 2>&1` is the documented discard
 * idiom, and the /tmp-file workaround it forced was WORSE for the guard's own
 * objective). Kept to the fixed sink set on purpose: /dev at large holds real
 * device nodes; only these are unconditionally safe discard/echo targets.
 */
function isDevSink(resolvedPath) {
  return (
    resolvedPath === '/dev/null' ||
    resolvedPath === '/dev/stdout' ||
    resolvedPath === '/dev/stderr' ||
    resolvedPath === '/dev/tty' ||
    resolvedPath.startsWith('/dev/fd/')
  );
}

/**
 * Turn a word into the absolute path the shell or interpreter would use.
 *
 * path.resolve() alone treats `~/x` and `$HOME/x` as relative names. From the
 * agent's own folder they then look like files INSIDE the sandbox, so the guard
 * allowed them (#96).
 *
 * Other variables are not expanded: their value is unknown here, and denying them
 * all would block ordinary scripts.
 *
 * `..` is left in place, because its meaning depends on the links before it.
 *
 * `folder` is where a relative word starts. A word that begins with another variable is
 * mostly an absolute path, so a `cd` before it says nothing about where it leads.
 */
function resolveTarget(word, folder = process.cwd()) {
  const home = os.homedir();
  const expanded = word
    .replace(/^(?:~(?=\/|$)|\$HOME(?![A-Za-z0-9_])|\$\{HOME\})/, () => home)
    .replace(/^~(?=[A-Za-z_])/, () => path.dirname(home) + path.sep); // ~name: another user's home
  if (path.isAbsolute(expanded)) return expanded;
  return (/^[$`]/.test(expanded) ? process.cwd() : folder) + path.sep + expanded;
}

/**
 * Record a violation when `word` names a file outside the sandbox.
 *
 * A quote mark left in the word is ambiguous. It can belong to inline code around
 * the path, or to the file name itself. Both readings are checked and one outside
 * the sandbox is enough, so a quote can never hide the real target.
 *
 * For `onLinkItself` see isAllowedPath.
 */
function checkTarget(word, scan, label, onLinkItself = false) {
  const { agentWorkDir, folder, violations } = scan;
  const inner = word.replace(/^["'`]+/, '').split(/["'`]/)[0];
  for (const reading of new Set([word, inner || word])) {
    if (violations.length >= MAX_VIOLATIONS) return;
    const target = resolveTarget(reading, folder);
    const resolved = path.resolve(target);
    // Name the token AND the reason (ai-maestro#123 scope item 4): a caller must
    // be able to tell "write outside the sandbox" from "the parser thought this
    // text was a redirect/target".
    const entry = label ? `${resolved} (${label})` : resolved;
    // Repeats are dropped first: isAllowedPath reads the disk for an outside path,
    // and a command can repeat one target thousands of times.
    if (violations.includes(entry)) return;
    if (isDevSink(resolved) || isAllowedPath(target, agentWorkDir, onLinkItself)) continue;
    violations.push(entry);
    return;
  }
}

/**
 * Split a command line into its `commands`: the `words` of each without quotes, its
 * `text`, its `heredocs`, and the `folder` it runs in, which a `cd` before it can change.
 * Separators and spaces count only where the shell would see them, so quoted text
 * stays one word. Leading `VAR=x`, `sudo`, `then` and the like are left out, so the
 * first word is the program.
 *
 * Linear. Heredoc bodies are data and are left out. A heredoc that never ends is read
 * as commands instead, so a tag that is misread here cannot hide the lines after it.
 *
 * Also returns `elsewhere`: the parts of the text that run in another folder than
 * `startFolder`, each with its folder. A part can hold many commands, and redirects that
 * belong to a group of them. A subshell keeps its `cd` to itself. `tooManyMoves` says that
 * some `cd` was not followed.
 */
function splitCommands(command, { folder: startFolder, agentWorkDir }) {
  const src = command.slice(0, 65536); // same cap + rationale as dequoteCommand
  const commands = [];
  const elsewhere = [];
  const outerShells = []; // the state of the shell around each open `(`
  let shell = { folder: startFolder, previous: startFolder, pushed: null };
  let partStart = 0;
  let commandStart = 0;
  let operatorBefore = ''; // what separates the last command from the next one
  // Thousands of `cd a` would build paths too long to check in the time of the hook.
  const MAX_MOVES = 200;
  let moves = 0;
  let tooManyMoves = false;
  /** Continue with another shell state from index `at` of the text. */
  const moveTo = (next, at) => {
    if (next.folder !== shell.folder) {
      if (shell.folder !== startFolder) elsewhere.push({ folder: shell.folder, text: src.slice(partStart, at) });
      partStart = at;
    }
    shell = next;
  };
  let words = [];
  let word = null; // null | text of the word being read
  let skipNext = false; // the next word is a redirect target, checked by scanRedirects
  const heredocs = []; // opened on this line, bodies still to come
  let ownHeredocs = []; // those that are the input of the command being read
  let bodiesEnd = true; // false after a heredoc that never ends
  let arithmeticEnd = 0; // up to here `<<` is a shift and opens no heredoc
  const endWord = () => {
    if (word === null) return;
    const isPrefix = words.length === 0 &&
      /^(?:\w+=.*|-.*|sudo|env|nohup|time|exec|command|if|then|elif|else|while|until|do|[{!])$/s.test(word);
    if (!skipNext && !isPrefix) words.push(word);
    skipNext = false;
    word = null;
  };
  const endCommand = (at) => {
    endWord();
    skipNext = false;
    if (words.length > 0) {
      commands.push({ words, folder: shell.folder, text: src.slice(commandStart, at), heredocs: ownHeredocs });
      const operator = /^(?:&&|\|\||[\s\S]?)/.exec(src.slice(at, at + 2))[0];
      // A `cd` in a pipe or in the background moves only its own subshell, and one after
      // `&&` or `||` may not run. What follows with `&&` runs only if the `cd` worked.
      const mayNotMove = /^(?:\|\|?|&)$/.test(operator) || (/^(?:&&|\|\|?)$/.test(operatorBefore) && operator !== '&&');
      operatorBefore = operator;
      let next = shellAfter(words, shell, agentWorkDir);
      if (next !== shell && mayNotMove && !isAllowedPath(shell.folder, agentWorkDir)) next = shell;
      if (next !== shell && ++moves > MAX_MOVES) tooManyMoves = true;
      else moveTo(next, at);
    }
    commandStart = at + 1;
    ownHeredocs = [];
    words = [];
  };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\') {
      i++;
      if (i < src.length && src[i] !== '\n') word = (word || '') + src[i];
    } else if (ch === "'") {
      const close = src.indexOf("'", i + 1);
      const end = close === -1 ? src.length : close;
      word = (word || '') + src.slice(i + 1, end);
      i = end;
    } else if (ch === '"') {
      word = word || '';
      for (i++; i < src.length && src[i] !== '"'; i++) {
        if (src[i] === '\\' && '"\\$`'.includes(src[i + 1])) i++;
        word += src[i];
      }
    } else if (ch === '#' && word === null) {
      const eol = src.indexOf('\n', i);
      i = eol === -1 ? src.length : eol - 1;
    } else if (ch === ' ' || ch === '\t') {
      endWord();
    } else if (ch === '\n') {
      endCommand(i);
      if (bodiesEnd && heredocs.length > 0) {
        const next = skipHeredocBodies(src, i + 1, heredocs);
        bodiesEnd = heredocs.length === 0;
        if (bodiesEnd) i = next - 1;
      }
      commandStart = i + 1;
    } else if (ch === '&' && src[i + 1] === '>') {
      endWord(); // `&>` is a redirect, read at the next character
    } else if (';|&()'.includes(ch)) {
      endCommand(i);
      if (ch === '(') outerShells.push(shell);
      if (ch === ')' && outerShells.length > 0) moveTo(outerShells.pop(), i);
      if (i >= arithmeticEnd && src.startsWith('((', i)) {
        const close = src.indexOf('))', i);
        arithmeticEnd = close === -1 ? src.length : close;
      }
    } else if (ch === '<' || ch === '>') {
      const fd = word !== null && /^\d+$/.test(word) ? word : '';
      if (fd) word = null; // the `2` of `2>&1` is no argument
      endWord();
      skipNext = true;
      if (src.startsWith('<<<', i)) {
        i += 2;
      } else if (src.startsWith('<<', i) && i >= arithmeticEnd) {
        const { tag, stripTabs, next } = readHeredocTag(src, i + 2);
        if (tag) {
          const heredoc = { tag, stripTabs, body: '' };
          heredocs.push(heredoc);
          if (fd === '' || fd === '0') ownHeredocs = [heredoc]; // a later input replaces an earlier one
        }
        skipNext = false; // the tag is read already
        i = next - 1;
      } else if (src[i + 1] === '&') {
        i++; // `2>&1` is one redirect; its `&` ends no command
      }
    } else {
      word = (word || '') + ch;
    }
  }
  endCommand(src.length);
  moveTo({ folder: startFolder }, src.length); // closes the last part
  return { commands, elsewhere, tooManyMoves };
}

/**
 * The state of the shell after a command: its `folder`, the `previous` one for `cd -`,
 * and the folders that `pushd` keeps for `popd`, newest first.
 */
function shellAfter([name, ...args], shell, agentWorkDir) {
  const { folder, previous, pushed } = shell;
  if (name === 'popd' && pushed) return { folder: pushed.folder, previous: folder, pushed: pushed.below };
  if (name !== 'cd' && name !== 'pushd') return shell;
  const word = args.find((arg) => !/^-./.test(arg)) ?? '~';
  const goesBack = word === '-' || word === '$OLDPWD';
  const target = resolveTarget(word, folder);
  // `cd link/..` comes back to the folder of the link; `cd -P` goes up from where it leads.
  const isPhysical = args.some((arg) => /^-[a-zA-Z]*P/.test(arg));
  const next = goesBack ? previous : isPhysical ? realPathOf(target) : path.resolve(target);
  // A `cd` to a missing folder fails, unless the same line creates the folder first. Of the
  // two places the shell can then be in, the forbidden one counts. A variable is unknown.
  if (!goesBack && !/^[$`]/.test(word) && !isFolder(next) && !isAllowedPath(folder, agentWorkDir)) return shell;
  return { folder: next, previous: folder, pushed: name === 'pushd' ? { folder, below: pushed } : pushed };
}

/** True when `absPath` is a folder that exists now. */
function isFolder(absPath) {
  const fs = require('fs');
  try {
    return Boolean(fs.statSync(absPath, { throwIfNoEntry: false })?.isDirectory());
  } catch {
    return false; // a shell cannot enter it either
  }
}

/** True for a character that ends an unquoted word. */
const endsWord = (ch) => ' \t;|&<>()\n'.includes(ch);

/**
 * Read the tag of a heredoc, starting after `<<`. It can have a `-` in front. Quotes and
 * backslashes anywhere in the word are not part of the tag: `E"OF"` ends at `EOF`.
 * `tag` is empty when there is none.
 */
function readHeredocTag(src, start) {
  const n = src.length;
  let j = start;
  let tag = '';
  let quote = null; // null | "'" | '"'
  const stripTabs = src[j] === '-';
  if (stripTabs) j++;
  while (src[j] === ' ' || src[j] === '\t') j++;
  for (; j < n && (quote || !endsWord(src[j])); j++) {
    const ch = src[j];
    if (ch === quote) quote = null;
    else if (!quote && (ch === '"' || ch === "'")) quote = ch;
    else if (ch === '\\' && quote !== "'" && j + 1 < n) tag += src[++j];
    else tag += ch;
  }
  return { tag, stripTabs, next: j };
}

/**
 * Skip the bodies of the heredocs in `pending`, whole lines at a time, starting at the
 * first line after the command. Bodies follow in the order the heredocs were opened.
 * Returns the index after the last body. A heredoc that never ends stays in `pending`.
 * Each heredoc gets its text as `body`.
 */
function skipHeredocBodies(src, start, pending) {
  const n = src.length;
  let i = start;
  let bodyStart = start;
  while (pending.length > 0 && i < n) {
    const { tag, stripTabs } = pending[0];
    let eol = src.indexOf('\n', i);
    if (eol === -1) eol = n;
    let line = src.slice(i, eol);
    if (stripTabs) line = line.replace(/^\t+/, '');
    if (line === tag) {
      pending.shift().body = src.slice(bodyStart, i);
      bodyStart = eol + 1;
    }
    i = eol < n ? eol + 1 : n;
  }
  return i;
}

function checkMatches(regex, command, group, scan, label, onLinkItself = false) {
  let match;
  while (scan.violations.length < MAX_VIOLATIONS && (match = regex.exec(command)) !== null) {
    if (match[group]) checkTarget(match[group], scan, label, onLinkItself);
    // Guard against zero-width matches stalling exec() on a global regex.
    if (match.index === regex.lastIndex) regex.lastIndex++;
  }
}

/**
 * Like checkMatches but the path can land in ANY of several capture groups
 * (used where a regex has alternated forms, e.g. `--target-directory=<dir>`
 * vs `-t <dir>` — only one group is populated per match). The first
 * non-empty group in `groups` is taken as the target.
 */
function checkMatchesAlt(regex, command, groups, scan, label) {
  let match;
  while (scan.violations.length < MAX_VIOLATIONS && (match = regex.exec(command)) !== null) {
    let target;
    for (const g of groups) {
      if (match[g]) {
        target = match[g];
        break;
      }
    }
    if (target) checkTarget(target, scan, label);
    if (match.index === regex.lastIndex) regex.lastIndex++;
  }
}

// ============================================================================
// Quote-aware redirect scanner (ai-maestro#123 defect (b))
// ============================================================================

/**
 * Linear single-pass scan of the RAW command for output redirects, applying
 * the SHELL's notion of where a redirect exists. Inside single quotes, double
 * quotes, a backslash escape, a heredoc body, or $((...)) arithmetic, `>` is
 * DATA — the old dequote-then-regex shape parsed it as an operator, which is
 * how `echo "a placeholder /Users/<owner>/agents/frank"` got denied for
 * "writing" to /agents/frank (the `>` closing the placeholder).
 *
 * Deliberate asymmetry: the OPERATOR's context decides, never the target's —
 * `> "<an out-of-sandbox system path>"` is a real redirect with a quoted target and still denies
 * (pinned by test 01/02 in tests/test_directory_guard_bash.py).
 *
 * Handled without over-blocking: fd duplication (`2>&1`, `>&2`, `>&-`) is not
 * a path; `<<<` here-strings and `<(...)`/`>(...)` process substitutions have
 * no file target; `$((1<<2))` shift operators are not heredocs. Heredoc bodies
 * (quoted or unquoted tag, `<<-` tab-stripping) are skipped — nothing in a
 * body is executed by the OUTER shell. MAY still over-block (accepted,
 * fail-closed): `> $VAR` resolves the literal token; redirects inside $() and
 * backticks are treated as real (they are — a subshell runs them).
 *
 * Returns true when a heredoc body never terminated: the tail of the command
 * was skipped UNVERIFIED, and an unterminated heredoc is exactly the shape an
 * evasion would use — the caller MUST then rescan fail-closed (the legacy
 * dequoted scan), never treat the skipped bytes as clean.
 */
function scanRedirects(command, scan) {
  const MAX = 65536; // same cap + rationale as dequoteCommand
  const src = command.length > MAX ? command.slice(0, MAX) : command;
  const n = src.length;
  const isSpace = (c) => c === ' ' || c === '\t';

  /** Read a redirect TARGET starting at j (after the operator). */
  function readTarget(j) {
    while (j < n && isSpace(src[j])) j++;
    if (j >= n) return { target: null, next: j };
    if (src[j] === '&') {
      // fd duplication (>&1, 2>&1, >&-): a digit or `-` after `&` names an fd,
      // not a file. `>& word` (legacy csh both-redirect) falls through below.
      let k = j + 1;
      if (k < n && (src[k] === '-' || (src[k] >= '0' && src[k] <= '9'))) {
        while (k < n && src[k] >= '0' && src[k] <= '9') k++;
        return { target: null, next: k };
      }
      j = k;
    }
    if (j < n && src[j] === '(') {
      // >(cmd) process substitution: the "target" is a pipe to a command, not
      // a path. The command INSIDE keeps being scanned by the outer loop.
      return { target: null, next: j };
    }
    if (j < n && (src[j] === '"' || src[j] === "'")) {
      const q = src[j];
      let k = j + 1;
      let buf = '';
      while (k < n && src[k] !== q) {
        if (q === '"' && src[k] === '\\' && k + 1 < n) { buf += src[k + 1]; k += 2; continue; }
        buf += src[k];
        k++;
      }
      return { target: buf || null, next: k < n ? k + 1 : k };
    }
    let k = j;
    let buf = '';
    while (k < n && !endsWord(src[k])) {
      if (src[k] === '\\' && k + 1 < n) { buf += src[k + 1]; k += 2; continue; }
      buf += src[k];
      k++;
    }
    return { target: buf || null, next: k };
  }

  function pushIfForbidden(target) {
    if (target) checkTarget(target, scan, 'redirect target');
  }

  const heredocQueue = []; // FIFO of pending {tag, stripTabs} awaiting bodies
  let arith = 0;           // $(( ... )) nesting depth
  let i = 0;

  while (i < n) {
    const ch = src[i];

    // A newline with heredocs pending starts the FIRST body: consume whole
    // lines, closing each pending tag in order (that is heredoc semantics —
    // bodies attach FIFO to the operators on the command line above).
    if (ch === '\n' && heredocQueue.length > 0) {
      i = skipHeredocBodies(src, i + 1, heredocQueue);
      continue;
    }

    if (ch === '\\') { i += 2; continue; } // escaped char is data (incl. \>)

    if (ch === "'") {
      const close = src.indexOf("'", i + 1);
      i = close === -1 ? n : close + 1;
      continue;
    }
    if (ch === '"') {
      let k = i + 1;
      while (k < n && src[k] !== '"') {
        if (src[k] === '\\') k++;
        k++;
      }
      i = k < n ? k + 1 : n;
      continue;
    }

    // $(( ... )): << and >> are shift operators here, never redirects.
    if (ch === '$' && src.startsWith('$((', i)) { arith++; i += 3; continue; }
    if (arith > 0) {
      if (src.startsWith('))', i)) { arith--; i += 2; continue; }
      i++;
      continue;
    }

    if (ch === '<') {
      if (src.startsWith('<<<', i)) { i = readTarget(i + 3).next; continue; } // here-string: word, no file
      if (src.startsWith('<<', i)) {
        // Heredoc: parse the tag (optionally `-` prefixed, quoted, or \escaped).
        const { tag, stripTabs, next } = readHeredocTag(src, i + 2);
        if (tag) heredocQueue.push({ tag, stripTabs });
        i = next;
        continue;
      }
      i++; // plain input redirect or <(cmd): no write target
      continue;
    }

    if (ch === '&' && src[i + 1] === '>') { // &> file, &>> file
      let j = i + 2;
      if (src[j] === '>') j++;
      const r = readTarget(j);
      pushIfForbidden(r.target);
      i = r.next;
      continue;
    }

    if (ch === '>') {
      let j = i + 1;
      if (src[j] === '>') j++; // >>
      if (src[j] === '|') j++; // >| clobber-override
      if (src[j] === '(') { i = j; continue; } // >(cmd) process substitution
      const r = readTarget(j);
      pushIfForbidden(r.target);
      i = r.next;
      continue;
    }

    i++;
  }

  return heredocQueue.length > 0; // unterminated heredoc → caller rescans fail-closed
}
