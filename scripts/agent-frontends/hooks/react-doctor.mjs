/**
 * Agent hook that runs React Doctor on changed files after an agent edits
 * them, and feeds any findings back to the agent. `pnpm agent-hooks:sync`
 * wires it into every supported frontend. Each frontend sends a different
 * payload and reads a different output shape:
 *
 * - Claude Code and Muse Code: `PostToolBatch`, once per batch of tool calls.
 * - Codex: `PostToolUse` (snake_case `hook_event_name`), per edit call.
 * - Cursor: `postToolUse` (camelCase event name), per edit call.
 * - Antigravity: `PostToolUse` (camelCase `hookEventName`) cannot add context,
 *   so it only marks the conversation as edited. `PostInvocation`, which runs
 *   after the model's tool calls finish, then scans and injects a system
 *   message. Antigravity hooks must always print JSON.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// --verbose scans on large diffs can exceed spawnSync's 1 MiB default.
const SPAWN_MAX_BUFFER_BYTES = 16 * 1024 * 1024;

const EDIT_TOOL_NAMES = new Set([
  // Claude Code
  "Edit",
  "Write",
  "MultiEdit",
  "NotebookEdit",
  "ApplyPatch",
  // Codex
  "apply_patch",
  // Muse Code and Antigravity
  "write_file",
  "edit_file",
  // Antigravity
  "write_to_file",
  "replace_file_content",
  "multi_replace_file_content",
]);

const readFileOrEmpty = (source) => {
  try {
    return readFileSync(source, "utf8");
  } catch {
    return "";
  }
};

const _decideAntigravityAction = (input) => {
  const key = String(input.conversationId || "unknown");
  if (input.hookEventName === "PostInvocation") {
    return { action: "scan-if-pending", format: "antigravity", key };
  }
  const isEdit = EDIT_TOOL_NAMES.has(input.toolCall?.name);
  return {
    action: isEdit ? "mark-pending" : "skip",
    format: "antigravity",
    key,
  };
};

/**
 * Decides what to do with one hook payload and which output shape the
 * calling frontend expects.
 */
export const decideHookAction = (input) => {
  if (input.hookEventName) {
    return _decideAntigravityAction(input);
  }
  const eventName = input.hook_event_name;
  if (eventName === "PostToolBatch") {
    const toolCalls = Array.isArray(input.tool_calls) ? input.tool_calls : [];
    const hasEdit = toolCalls.some((toolCall) => {
      return EDIT_TOOL_NAMES.has(toolCall.tool_name);
    });
    return { action: hasEdit ? "scan" : "skip", format: "post-tool-batch" };
  }
  const format = eventName === "PostToolUse" ? "post-tool-use" : "cursor";
  const toolName = input.tool_name;
  const shouldScan = !toolName || EDIT_TOOL_NAMES.has(toolName);
  return { action: shouldScan ? "scan" : "skip", format };
};

/**
 * Builds the stdout text for a frontend. `message` is null when there is
 * nothing to report. Returns null when nothing should be printed.
 */
export const formatHookOutput = (format, message) => {
  if (format === "antigravity") {
    return message === null
      ? "{}"
      : JSON.stringify({
          injectSteps: [{ systemMessage: { systemMessage: message } }],
        });
  }
  if (message === null) {
    return null;
  }
  if (format === "cursor") {
    return JSON.stringify({ additional_context: message });
  }
  const hookEventName =
    format === "post-tool-batch" ? "PostToolBatch" : "PostToolUse";
  return JSON.stringify({
    hookSpecificOutput: { hookEventName, additionalContext: message },
  });
};

const runReactDoctor = (outputPath) => {
  // Each candidate is a single shell command string (not an args array):
  // `shell: true` is required to run the Windows `.cmd` shims, and an args
  // array with `shell: true` trips Node's DEP0190. A missing command exits
  // 127 via a POSIX shell (no ENOENT error) and 9009 via cmd.exe, so fall
  // through on those. The local bin is probed with existsSync (its `./`
  // prefix form is not runnable by cmd.exe at all). With no runner found,
  // exit 0 silently, since stdout is parsed as the hook's JSON.
  const localBin =
    process.platform === "win32"
      ? "node_modules\\.bin\\react-doctor.cmd"
      : "./node_modules/.bin/react-doctor";
  const commands = [
    ...(existsSync(localBin)
      ? [localBin + " --verbose --scope changed --blocking warning --no-score"]
      : []),
    "react-doctor --verbose --scope changed --blocking warning --no-score",
    "pnpm dlx react-doctor@latest --verbose --scope changed --blocking warning --no-score",
    "npx --yes react-doctor@latest --verbose --scope changed --blocking warning --no-score",
  ];

  for (const command of commands) {
    const result = spawnSync(command, {
      encoding: "utf8",
      shell: true,
      maxBuffer: SPAWN_MAX_BUFFER_BYTES,
    });
    if (
      result.error?.code === "ENOENT" ||
      result.status === 127 ||
      result.status === 9009
    )
      continue;
    try {
      writeFileSync(outputPath, (result.stdout || "") + (result.stderr || ""));
    } catch {}
    return result.status;
  }

  return 0;
};

const cleanup = (...paths) => {
  for (const path of paths) {
    try {
      unlinkSync(path);
    } catch {}
  }
};

const _pendingMarkerPath = (key) => {
  const safeKey = key.replace(/[^A-Za-z0-9_-]/g, "_");
  return join(tmpdir(), `react-doctor-agent-hook-${safeKey}.pending`);
};

/** Runs the scan and returns the findings message, or null when clean. */
const scanChangedFiles = () => {
  // This script lives at scripts/agent-frontends/hooks/, three levels below
  // the repo root, so the root resolves the same way for every frontend.
  const projectRoot = join(__dirname, "../../..");
  const outputPath = join(
    tmpdir(),
    `react-doctor-agent-hook-output-${process.pid}.txt`,
  );
  try {
    process.chdir(projectRoot);
  } catch {
    return null;
  }
  const scanResult = runReactDoctor(outputPath);
  // The write in runReactDoctor is best-effort (unwritable tmpdir), so the
  // read is too. A hook must never crash the agent loop with a stack trace.
  const scanOutput = scanResult === 0 ? "" : readFileOrEmpty(outputPath).trim();
  cleanup(outputPath);
  if (!scanOutput) {
    return null;
  }
  return `React Doctor found issues in the changed files. Review this output and fix the regressions before finishing. For confirmed issues that cannot be fixed now, create GitHub issues with the rule, file/line, confidence, impact, and proposed fix.\n\n${scanOutput}`;
};

const _resolveMessage = (decision) => {
  if (decision.action === "scan") {
    return scanChangedFiles();
  }
  if (decision.action === "mark-pending") {
    try {
      writeFileSync(_pendingMarkerPath(decision.key), "");
    } catch {}
    return null;
  }
  if (decision.action === "scan-if-pending") {
    const markerPath = _pendingMarkerPath(decision.key);
    if (!existsSync(markerPath)) {
      return null;
    }
    cleanup(markerPath);
    return scanChangedFiles();
  }
  return null;
};

const main = () => {
  let input;
  try {
    input = JSON.parse(readFileOrEmpty(0) || "{}");
  } catch {
    input = {};
  }
  const decision = decideHookAction(input);
  const output = formatHookOutput(decision.format, _resolveMessage(decision));
  if (output !== null) {
    console.log(output);
  }
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
