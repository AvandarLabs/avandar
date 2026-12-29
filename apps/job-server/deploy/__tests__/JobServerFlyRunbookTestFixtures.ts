import { spawnSync } from "node:child_process";
import {
  accessSync,
  constants,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { delimiter, join } from "node:path";
import { DeployScriptsTestFixtures } from "./DeployScriptsTestFixtures";
import type { SpawnSyncReturns } from "node:child_process";

const RUNBOOK_PATH = join(
  DeployScriptsTestFixtures.DEPLOY_DIR,
  "../../../docs/architecture/job-server-fly-runbook.md",
);

const PARSE_DOTENV_FIXTURE = join(
  DeployScriptsTestFixtures.DEPLOY_DIR,
  "__tests__",
  "parseDotenvFixture.mjs",
);

function _isExecutableFile(filePath: string): boolean {
  try {
    accessSync(filePath, constants.X_OK);
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function _getShellBinaryFromPaths(
  options: Readonly<{
    shell: "bash" | "zsh";
    pathEnv?: string;
    fallbackPaths?: readonly string[];
  }>,
): string | undefined {
  const dirs = [
    ...(options.pathEnv ?? process.env.PATH ?? "").split(delimiter),
    ...(options.fallbackPaths ?? ["/bin", "/usr/bin"]),
  ].filter((dir) => {
    return dir.length > 0;
  });
  return dirs
    .map((dir) => {
      return join(dir, options.shell);
    })
    .find(_isExecutableFile);
}

const HAS_ZSH: boolean =
  _getShellBinaryFromPaths({ shell: "zsh" }) !== undefined;

const AVAILABLE_SHELLS: ReadonlyArray<"bash" | "zsh"> = HAS_ZSH
  ? (["bash", "zsh"] as const)
  : (["bash"] as const);

/** Extracted fenced `bash` block with its enclosing heading and step label. */
export type RunbookBashBlock = {
  heading: string;
  step: string;
  code: string;
};

/** Options for running an extracted runbook snippet in `bash` or `zsh`. */
export type RunShellSnippetOptions = {
  shell: "bash" | "zsh";
  shellBinary?: string;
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
  return line.length >= indent && line.slice(0, indent).trim() === ""
    ? line.slice(indent)
    : line;
}

function _readRunbookMarkdown(): string {
  return readFileSync(RUNBOOK_PATH, "utf8");
}

function _extractRunbookBashBlocks(
  markdown: string = _readRunbookMarkdown(),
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

function _findRunbookBashBlock(
  options: Readonly<{
    heading?: string;
    step?: string;
    contains: string | RegExp;
  }>,
): RunbookBashBlock {
  const matches = _extractRunbookBashBlocks().filter((block) => {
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

function _writeMockCli(
  options: Readonly<{ binDir: string; name: string; scriptBody: string }>,
): string {
  const target = join(options.binDir, options.name);
  writeFileSync(target, options.scriptBody, { mode: 0o755 });
  return target;
}

type MockFlyBodyOptions = {
  argvLog: string;
  payloadLog: string;
  listPath: string;
  listRc: number;
  exitCode: number;
};

function _buildMockFlyBody(options: Readonly<MockFlyBodyOptions>): string {
  return `#!/bin/sh
printf "fly %s\\n" "$*" >> "${options.argvLog}"
if [ "$1" = "apps" ] && [ "$2" = "list" ]; then
  cat "${options.listPath}"
  exit ${options.listRc}
fi
if [ "$1" = "secrets" ] && [ "$2" = "import" ]; then
  node "${PARSE_DOTENV_FIXTURE}" fly >> "${options.payloadLog}" || exit $?
fi
exit ${options.exitCode}
`;
}

function _buildMockSupabaseBody(
  options: Readonly<{ argvLog: string; payloadLog: string; exitCode: number }>,
): string {
  return `#!/bin/sh
printf "supabase %s\\n" "$*" >> "${options.argvLog}"
prev=""
for arg in "$@"; do
  if [ "$prev" = "--env-file" ]; then node "${PARSE_DOTENV_FIXTURE}" godotenv "$arg" >> "${options.payloadLog}" || exit $?; fi
  prev="$arg"
done
exit ${options.exitCode}
`;
}

function _buildMockCurlBody(
  options: Readonly<{ argvLog: string; payloadLog: string; exitCode: number }>,
): string {
  return `#!/bin/sh
printf "curl %s\\n" "$*" >> "${options.argvLog}"
for arg in "$@"; do
  case "$arg" in @*) cat "\${arg#@}" >> "${options.payloadLog}" ;; esac
done
exit ${options.exitCode}
`;
}

function _installRecordingClis(
  options: Readonly<{
    tempDirs: string[];
    exitCode?: number;
    flyAppsListOutput?: string;
    flyAppsListExitCode?: number;
  }>,
): { binDir: string; argvLog: string; payloadLog: string } {
  const binDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const logDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const argvLog = join(logDir, "argv.log");
  const payloadLog = join(logDir, "payload.log");
  const listPath = join(logDir, "apps-list.out");
  writeFileSync(listPath, options.flyAppsListOutput ?? "");
  const exitCode = options.exitCode ?? 0;
  _writeMockCli({
    binDir,
    name: "fly",
    scriptBody: _buildMockFlyBody({
      argvLog,
      payloadLog,
      listPath,
      listRc: options.flyAppsListExitCode ?? 0,
      exitCode,
    }),
  });
  _writeMockCli({
    binDir,
    name: "supabase",
    scriptBody: _buildMockSupabaseBody({ argvLog, payloadLog, exitCode }),
  });
  _writeMockCli({
    binDir,
    name: "curl",
    scriptBody: _buildMockCurlBody({ argvLog, payloadLog, exitCode }),
  });
  return { binDir, argvLog, payloadLog };
}

function _createRunbookTestEnv(
  options: Readonly<{
    tempDirs: string[];
    binDir?: string;
    extra?: Readonly<Record<string, string>>;
  }>,
): { tmpDir: string; env: Record<string, string> } {
  const tmpDir = DeployScriptsTestFixtures.createTempDir(options.tempDirs);
  const basePath = process.env.PATH ?? "";
  const pathValue =
    options.binDir !== undefined ? `${options.binDir}:${basePath}` : basePath;
  return {
    tmpDir,
    env: { PATH: pathValue, TMPDIR: tmpDir, NO_COLOR: "1", ...options.extra },
  };
}

function _spawnShellSnippet(
  options: Readonly<{ bin: string; snippet: Readonly<RunShellSnippetOptions> }>,
): SpawnSyncReturns<string> {
  const { bin, snippet } = options;
  const baseEnv: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    NO_COLOR: "1",
    ...snippet.env,
  };
  const histFile = snippet.interactiveHistFile;
  if (snippet.shell !== "zsh" || histFile === undefined) {
    const command = `${snippet.traceOuter ? "set -x\n" : ""}${snippet.code}`;
    const args =
      snippet.shell === "bash" ? ["-c", command] : ["-f", "-c", command];
    return spawnSync(bin, args, {
      cwd: snippet.cwd,
      encoding: "utf8",
      input: snippet.stdin,
      env: baseEnv,
    });
  }
  const lines = [
    "setopt INC_APPEND_HISTORY NO_PROMPT_SP",
    ...(snippet.traceOuter ? ["set -x"] : []),
    snippet.code,
    ...(snippet.stdin !== undefined ? [snippet.stdin.replace(/\n$/, "")] : []),
    "exit $?",
    "",
  ];
  return spawnSync(bin, ["-f", "-i", "+Z"], {
    cwd: snippet.cwd,
    encoding: "utf8",
    input: lines.join("\n"),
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

function _runShellSnippet(options: Readonly<RunShellSnippetOptions>): {
  status: number;
  stdout: string;
  stderr: string;
} {
  const bin =
    options.shellBinary ?? _getShellBinaryFromPaths({ shell: options.shell });
  if (bin === undefined) {
    throw new Error(
      `Shell binary not found for "${options.shell}" on PATH or default system paths.`,
    );
  }
  const result = _spawnShellSnippet({ bin, snippet: options });

  if (result.error !== undefined || result.status === null) {
    const detail =
      result.error?.message ?? `signal: ${result.signal ?? "none"}`;
    throw new Error(
      `Failed to spawn ${options.shell} binary "${bin}": ${detail}`,
      result.error !== undefined ? { cause: result.error } : undefined,
    );
  }
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

/**
 * Finds fenced commands in the Fly runbook and runs them under the shells and
 * fake CLIs used by its integration tests.
 */
export const JobServerFlyRunbookTestFixtures = {
  /** Absolute path of `docs/architecture/job-server-fly-runbook.md`. */
  RUNBOOK_PATH,
  /** Absolute path of the upstream-faithful dotenv fixture parser CLI. */
  PARSE_DOTENV_FIXTURE,
  /**
   * Locates an executable `bash` or `zsh` binary across `pathEnv` and
   * `fallbackPaths`. Used by runbook tests to detect available shells.
   */
  getShellBinaryFromPaths: _getShellBinaryFromPaths,
  /** Whether an executable `zsh` binary is available on this host. */
  HAS_ZSH,
  /** Shells available on this host for runbook behavioral tests. */
  AVAILABLE_SHELLS,
  /** Reads `docs/architecture/job-server-fly-runbook.md` as UTF-8 text. */
  readRunbookMarkdown: _readRunbookMarkdown,
  /**
   * Extracts all fenced `bash` blocks with heading and numbered step context.
   */
  extractRunbookBashBlocks: _extractRunbookBashBlocks,
  /**
   * Finds the single fenced `bash` block matching the given heading, step, and
   * content pattern. Throws if zero or multiple blocks match.
   */
  findRunbookBashBlock: _findRunbookBashBlock,
  /** Writes an executable mock CLI script into `binDir`. */
  writeMockCli: _writeMockCli,
  /**
   * Installs fake `fly`, `supabase`, and `curl` CLIs that record argv and stdin
   * or file payloads. Used by the Fly runbook integration suites.
   */
  installRecordingClis: _installRecordingClis,
  /**
   * Builds an isolated `TMPDIR` and cleaned env with optional mock `binDir` on
   * `PATH`. Used by runbook integration suites to inspect temp files.
   */
  createRunbookTestEnv: _createRunbookTestEnv,
  /**
   * Runs a shell snippet in `bash` or `zsh`, optionally with outer `set -x`
   * tracing or an interactive `zsh` `HISTFILE` session. Throws if the shell
   * binary is missing or fails to spawn.
   */
  runShellSnippet: _runShellSnippet,
};
