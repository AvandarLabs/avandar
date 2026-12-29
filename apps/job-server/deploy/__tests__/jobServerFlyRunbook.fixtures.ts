/** Shared fixtures for executing fenced bash blocks from the Fly runbook. */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createTempDir, DEPLOY_DIR } from "./deployScripts.fixtures";
import type { SpawnSyncReturns } from "node:child_process";

/** Absolute path of `docs/architecture/job-server-fly-runbook.md`. */
export const RUNBOOK_PATH = join(
  DEPLOY_DIR,
  "..",
  "..",
  "..",
  "docs",
  "architecture",
  "job-server-fly-runbook.md",
);

/** Extracted fenced `bash` block with its enclosing heading and step label. */
export type RunbookBashBlock = {
  heading: string;
  step: string;
  code: string;
};

/** Options for running an extracted runbook snippet in `bash` or `zsh`. */
export type RunShellSnippetOptions = {
  shell: "bash" | "zsh";
  code: string;
  env?: Readonly<Record<string, string>>;
  cwd?: string;
  stdin?: string;
  traceOuter?: boolean;
  interactiveHistFile?: string;
};

function _stripFenceIndent(
  options: Readonly<{ line: string; indent: number }>,
): string {
  const { line, indent } = options;
  if (line.length >= indent && line.slice(0, indent).trim() === "") {
    return line.slice(indent);
  }
  return line;
}

/** Reads `docs/architecture/job-server-fly-runbook.md` as UTF-8 text. */
export function readRunbookMarkdown(): string {
  return readFileSync(RUNBOOK_PATH, "utf8");
}

/** Extracts all fenced `bash` blocks with heading and numbered step context. */
export function extractRunbookBashBlocks(
  markdown: string = readRunbookMarkdown(),
): RunbookBashBlock[] {
  const blocks: RunbookBashBlock[] = [];
  let currentHeading = "";
  let currentStep = "";
  let inBashFence = false;
  let fenceIndent = 0;
  let currentLines: string[] = [];

  markdown.split("\n").forEach((line) => {
    if (inBashFence) {
      if (/^\s*```\s*$/.test(line)) {
        blocks.push({
          heading: currentHeading,
          step: currentStep,
          code: currentLines.join("\n"),
        });
        inBashFence = false;
        currentLines = [];
      } else {
        currentLines.push(_stripFenceIndent({ line, indent: fenceIndent }));
      }
      return;
    }

    const headingMatch = /^#{2,6}\s+(.+?)\s*$/.exec(line);
    if (headingMatch) {
      currentHeading = headingMatch[1] ?? "";
      currentStep = "";
      return;
    }

    const stepMatch = /^(\d+)\.\s+\*\*(.+)$/.exec(line);
    if (stepMatch) {
      currentStep = `${stepMatch[1]}. ${(stepMatch[2] ?? "").replace(/\*\*.*/, "")}`;
      return;
    }

    const fenceMatch = /^(\s*)```bash\s*$/.exec(line);
    if (fenceMatch) {
      inBashFence = true;
      fenceIndent = (fenceMatch[1] ?? "").length;
      currentLines = [];
    }
  });

  return blocks;
}

/**
 * Finds the single fenced `bash` block matching the given heading, step, and
 * content pattern. Throws if zero or multiple blocks match.
 */
export function findRunbookBashBlock(
  options: Readonly<{
    heading?: string;
    step?: string;
    contains: string | RegExp;
  }>,
): RunbookBashBlock {
  const matches = extractRunbookBashBlocks().filter((block) => {
    if (options.heading !== undefined && block.heading !== options.heading) {
      return false;
    }
    if (options.step !== undefined && !block.step.startsWith(options.step)) {
      return false;
    }
    if (typeof options.contains === "string") {
      return block.code.includes(options.contains);
    }
    return options.contains.test(block.code);
  });

  const [matchedBlock] = matches;
  if (matches.length !== 1 || matchedBlock === undefined) {
    throw new Error(
      `Expected 1 runbook bash block for ${JSON.stringify(options)}, found ${matches.length}.`,
    );
  }
  return matchedBlock;
}

/** Writes an executable mock CLI script into `binDir`. */
export function writeMockCli(
  options: Readonly<{ binDir: string; name: string; scriptBody: string }>,
): string {
  const target = join(options.binDir, options.name);
  writeFileSync(target, options.scriptBody, { mode: 0o755 });
  return target;
}

type MockFlyBodyOptions = {
  argvLog: string;
  payloadLog: string;
  listOut: string;
  listRc: number;
  exitCode: number;
};

function _buildMockFlyBody(options: Readonly<MockFlyBodyOptions>): string {
  return [
    "#!/bin/sh",
    `printf "fly %s\\n" "$*" >> "${options.argvLog}"`,
    'if [ "$1" = "apps" ] && [ "$2" = "list" ]; then',
    `  printf "%b" "${options.listOut}"`,
    `  exit ${options.listRc}`,
    "fi",
    'if [ "$1" = "secrets" ] && [ "$2" = "import" ]; then',
    `  cat >> "${options.payloadLog}"`,
    "fi",
    `exit ${options.exitCode}`,
    "",
  ].join("\n");
}

function _buildMockSupabaseBody(
  options: Readonly<{ argvLog: string; payloadLog: string; exitCode: number }>,
): string {
  return [
    "#!/bin/sh",
    `printf "supabase %s\\n" "$*" >> "${options.argvLog}"`,
    'prev=""',
    'for arg in "$@"; do',
    '  if [ "$prev" = "--env-file" ]; then',
    `    cat "$arg" >> "${options.payloadLog}"`,
    "  fi",
    '  prev="$arg"',
    "done",
    `exit ${options.exitCode}`,
    "",
  ].join("\n");
}

function _buildMockCurlBody(
  options: Readonly<{ argvLog: string; payloadLog: string; exitCode: number }>,
): string {
  return [
    "#!/bin/sh",
    `printf "curl %s\\n" "$*" >> "${options.argvLog}"`,
    'for arg in "$@"; do',
    '  case "$arg" in',
    "    @*)",
    '      header_path="${arg#@}"',
    `      cat "$header_path" >> "${options.payloadLog}"`,
    "      ;;",
    "  esac",
    "done",
    `exit ${options.exitCode}`,
    "",
  ].join("\n");
}

/**
 * Installs fake `fly`, `supabase`, and `curl` CLIs that record argv and stdin
 * or file payloads. Used by the Fly runbook integration suites.
 */
export function installRecordingClis(
  options: Readonly<{
    tempDirs: string[];
    exitCode?: number;
    flyAppsListOutput?: string;
    flyAppsListExitCode?: number;
  }>,
): {
  binDir: string;
  argvLog: string;
  payloadLog: string;
} {
  const binDir = createTempDir(options.tempDirs);
  const logDir = createTempDir(options.tempDirs);
  const argvLog = join(logDir, "argv.log");
  const payloadLog = join(logDir, "payload.log");
  const exitCode = options.exitCode ?? 0;

  writeMockCli({
    binDir,
    name: "fly",
    scriptBody: _buildMockFlyBody({
      argvLog,
      payloadLog,
      listOut: options.flyAppsListOutput ?? "",
      listRc: options.flyAppsListExitCode ?? 0,
      exitCode,
    }),
  });
  writeMockCli({
    binDir,
    name: "supabase",
    scriptBody: _buildMockSupabaseBody({ argvLog, payloadLog, exitCode }),
  });
  writeMockCli({
    binDir,
    name: "curl",
    scriptBody: _buildMockCurlBody({ argvLog, payloadLog, exitCode }),
  });

  return { binDir, argvLog, payloadLog };
}

/**
 * Builds an isolated `TMPDIR` and cleaned env with optional mock `binDir` on
 * `PATH`. Used by runbook integration suites to inspect temp files.
 */
export function createRunbookTestEnv(
  options: Readonly<{
    tempDirs: string[];
    binDir?: string;
    extra?: Readonly<Record<string, string>>;
  }>,
): { tmpDir: string; env: Record<string, string> } {
  const tmpDir = createTempDir(options.tempDirs);
  const basePath = process.env.PATH ?? "";
  const pathValue =
    options.binDir !== undefined ? `${options.binDir}:${basePath}` : basePath;
  return {
    tmpDir,
    env: {
      PATH: pathValue,
      TMPDIR: tmpDir,
      NO_COLOR: "1",
      ...options.extra,
    },
  };
}

function _runInteractiveZshSnippet(
  options: Readonly<{
    snippet: Readonly<RunShellSnippetOptions>;
    histFile: string;
    baseEnv: Readonly<Record<string, string>>;
    traceLine: string;
  }>,
): SpawnSyncReturns<string> {
  const { snippet, histFile, baseEnv, traceLine } = options;
  const script = [
    "setopt INC_APPEND_HISTORY NO_PROMPT_SP",
    traceLine.trimEnd(),
    snippet.code,
    snippet.stdin !== undefined ? snippet.stdin.replace(/\n$/, "") : "",
    "exit $?",
    "",
  ]
    .filter((part, index) => {
      return part.length > 0 || index === 5;
    })
    .join("\n");
  return spawnSync("/bin/zsh", ["-f", "-i", "+Z"], {
    cwd: snippet.cwd,
    encoding: "utf8",
    input: script,
    env: {
      ...baseEnv,
      HISTFILE: histFile,
      HISTSIZE: "100",
      SAVEHIST: "100",
      PROMPT: "",
      RPROMPT: "",
    },
  });
}

/**
 * Runs a shell snippet in `/bin/bash` or `/bin/zsh`, optionally with outer
 * `set -x` tracing or an interactive `zsh` `HISTFILE` session.
 */
export function runShellSnippet(
  options: Readonly<RunShellSnippetOptions>,
): SpawnSyncReturns<string> {
  const baseEnv: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    NO_COLOR: "1",
    ...options.env,
  };
  const traceLine = options.traceOuter ? "set -x\n" : "";

  if (options.shell === "zsh" && options.interactiveHistFile !== undefined) {
    return _runInteractiveZshSnippet({
      snippet: options,
      histFile: options.interactiveHistFile,
      baseEnv,
      traceLine,
    });
  }

  const bin = options.shell === "bash" ? "/bin/bash" : "/bin/zsh";
  const args =
    options.shell === "bash"
      ? ["-c", `${traceLine}${options.code}`]
      : ["-f", "-c", `${traceLine}${options.code}`];
  return spawnSync(bin, args, {
    cwd: options.cwd,
    encoding: "utf8",
    input: options.stdin,
    env: baseEnv,
  });
}
