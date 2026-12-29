import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sanitizeDriverText } from "./driver/driverEvidenceHelpers";
import { buildAndVerifyRelease } from "./driver/releaseGuard";
import { runApp } from "./driver/runApp";
import type { DriverTargetTriple } from "./driver/driverStageHelpers";

/** Execution mode selected for `desktop:check`. */
export type DesktopCheckMode = "all" | "behavior-only" | "mechanical-only";

/** Subprocess invocation descriptor for a shell-free command stage. */
export type DesktopCheckCommand = {
  command: string;
  args: readonly string[];
  cwd: string;
  env?: Readonly<Record<string, string>>;
};

/** One serial check stage executed by `checkDesktop`. */
export type DesktopCheckStage =
  | {
      id: string;
      group: "mechanical" | "behavior";
      kind: "command";
      command: DesktopCheckCommand;
    }
  | {
      id: "mac-arm64-launch" | "mac-x86_64-launch";
      group: "behavior";
      kind: "driver-launch";
      target: DriverTargetTriple;
      spec: string;
    }
  | {
      id: "release-guard";
      group: "behavior";
      kind: "release-guard";
      target: DriverTargetTriple;
    };

/** Injectable collaborators and IO hooks for running or testing checks. */
export type CheckDesktopOptions = {
  repoRoot?: string;
  runStage?: (stage: DesktopCheckStage) => Promise<number>;
  runCommand?: (command: Readonly<DesktopCheckCommand>) => Promise<number>;
  runAppFn?: typeof runApp;
  buildAndVerifyReleaseFn?: typeof buildAndVerifyRelease;
  writeStdout?: (text: string) => void;
  writeStderr?: (text: string) => void;
  now?: () => number;
};

type StageExecutionContext = Required<Omit<CheckDesktopOptions, "runStage">> &
  Pick<CheckDesktopOptions, "runStage">;

type StageCallOptions = {
  stage: DesktopCheckStage;
  context: Readonly<StageExecutionContext>;
};

const DESKTOP_PNPM_STAGES = [
  ["unit-tests", "test"],
  ["integration-tests", "test:integration"],
  ["rust-test", "cargo:test"],
  ["rust-fmt", "cargo:fmt"],
  ["rust-clippy", "cargo:clippy"],
] as const;

const WINDOWS_CHECK_ARGS = [
  "check",
  "--manifest-path",
  "src-tauri/Cargo.toml",
  "--all-targets",
  "--target",
  "x86_64-pc-windows-gnu",
] as const;

const WINDOWS_MINGW_ENV: Readonly<Record<string, string>> = {
  CC_x86_64_pc_windows_gnu: "x86_64-w64-mingw32-gcc",
  CXX_x86_64_pc_windows_gnu: "x86_64-w64-mingw32-g++",
  AR_x86_64_pc_windows_gnu: "x86_64-w64-mingw32-ar",
  CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER: "x86_64-w64-mingw32-gcc",
};

const MAC_LAUNCH_SPECS = [
  ["mac-arm64-launch", "aarch64-apple-darwin"],
  ["mac-x86_64-launch", "x86_64-apple-darwin"],
] as const;

function _isDirectCliExecution(): boolean {
  const invokedPath = process.argv[1];
  if (invokedPath === undefined || invokedPath.length === 0) {
    return false;
  }
  try {
    return (
      realpathSync(fileURLToPath(import.meta.url)) === realpathSync(invokedPath)
    );
  } catch {
    return import.meta.url === pathToFileURL(resolve(invokedPath)).href;
  }
}

function _writeLine(
  options: Readonly<{ write: (text: string) => void; line: string }>,
): void {
  options.write(`${sanitizeDriverText(options.line)}\n`);
}

function _parseCheckDesktopArgs(args: readonly string[]): DesktopCheckMode {
  const flags = args.reduce(
    (state, token) => {
      if (token === "--") {
        return state;
      }
      if (token === "--behavior-only") {
        return { ...state, behaviorOnly: true };
      }
      if (token === "--mechanical-only") {
        return { ...state, mechanicalOnly: true };
      }
      throw new Error(`Unknown desktop:check argument: ${token}`);
    },
    { behaviorOnly: false, mechanicalOnly: false },
  );
  if (flags.behaviorOnly && flags.mechanicalOnly) {
    throw new Error("Cannot combine --behavior-only and --mechanical-only");
  }
  return flags.behaviorOnly
    ? "behavior-only"
    : flags.mechanicalOnly
      ? "mechanical-only"
      : "all";
}

function _buildMechanicalStages(repoRoot: string): DesktopCheckStage[] {
  return (["format", "type-check", "lint", "type-check:desktop"] as const).map(
    (script) => {
      return {
        id: script,
        group: "mechanical",
        kind: "command",
        command: { command: "pnpm", args: [script], cwd: repoRoot },
      };
    },
  );
}

function _buildBehaviorStages(repoRoot: string): DesktopCheckStage[] {
  const pnpmStages: DesktopCheckStage[] = DESKTOP_PNPM_STAGES.map(
    ([id, script]) => {
      return {
        id,
        group: "behavior",
        kind: "command",
        command: {
          command: "pnpm",
          args: ["--filter", "@avandar/desktop", script],
          cwd: repoRoot,
        },
      };
    },
  );
  const launchStages: DesktopCheckStage[] = MAC_LAUNCH_SPECS.map(
    ([id, target]) => {
      return {
        id,
        group: "behavior",
        kind: "driver-launch",
        target,
        spec: "tests/launch.spec.ts",
      };
    },
  );
  return [
    ...pnpmStages,
    {
      id: "windows-check",
      group: "behavior",
      kind: "command",
      command: {
        command: "cargo",
        args: WINDOWS_CHECK_ARGS,
        cwd: resolve(repoRoot, "apps/desktop"),
        env: WINDOWS_MINGW_ENV,
      },
    },
    ...launchStages,
    {
      id: "release-guard",
      group: "behavior",
      kind: "release-guard",
      target: "aarch64-apple-darwin",
    },
  ];
}

function _selectStagesForMode(
  options: Readonly<{ mode: DesktopCheckMode; repoRoot: string }>,
): DesktopCheckStage[] {
  const { mode, repoRoot } = options;
  if (mode === "mechanical-only") {
    return _buildMechanicalStages(repoRoot);
  }
  if (mode === "behavior-only") {
    return _buildBehaviorStages(repoRoot);
  }
  return [
    ..._buildMechanicalStages(repoRoot),
    ..._buildBehaviorStages(repoRoot),
  ];
}

function _spawnStageCommand(
  command: Readonly<DesktopCheckCommand>,
): Promise<number> {
  return new Promise<number>((resolvePromise, rejectPromise) => {
    const env =
      command.env !== undefined
        ? { ...process.env, ...command.env }
        : process.env;
    const child = spawn(command.command, [...command.args], {
      cwd: command.cwd,
      env,
      stdio: "inherit",
    });
    child.once("error", rejectPromise);
    child.once("exit", (code, signal) => {
      resolvePromise(signal !== null ? 1 : (code ?? 1));
    });
  });
}

function _formatDurationMs(durationMs: number): string {
  const clamped = Math.max(0, durationMs);
  return clamped < 1000 ? `${clamped}ms` : `${(clamped / 1000).toFixed(2)}s`;
}

function _makeStageContext(
  options: Readonly<CheckDesktopOptions>,
): StageExecutionContext {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  return {
    repoRoot: options.repoRoot ?? resolve(currentDir, "../../.."),
    runStage: options.runStage,
    runCommand: options.runCommand ?? _spawnStageCommand,
    runAppFn: options.runAppFn ?? runApp,
    buildAndVerifyReleaseFn:
      options.buildAndVerifyReleaseFn ?? buildAndVerifyRelease,
    writeStdout:
      options.writeStdout ??
      ((text: string) => {
        process.stdout.write(text);
      }),
    writeStderr:
      options.writeStderr ??
      ((text: string) => {
        process.stderr.write(text);
      }),
    now: options.now ?? Date.now,
  };
}

async function _dispatchStage(
  options: Readonly<StageCallOptions>,
): Promise<number> {
  const { stage, context } = options;
  if (context.runStage !== undefined) {
    return context.runStage(stage);
  }
  if (stage.kind === "command") {
    return context.runCommand(stage.command);
  }
  if (stage.kind === "driver-launch") {
    return context.runAppFn(stage.target, stage.spec, {
      repoRoot: context.repoRoot,
    });
  }
  await context.buildAndVerifyReleaseFn({
    target: stage.target,
    repoRoot: context.repoRoot,
  });
  return 0;
}

async function _executeStageWithReporting(
  options: Readonly<StageCallOptions>,
): Promise<number> {
  const { stage, context } = options;
  _writeLine({
    write: context.writeStdout,
    line: `[desktop:check] START ${stage.id}`,
  });
  const startedAt = context.now();
  try {
    const exitCode = await _dispatchStage({ stage, context });
    const elapsed = _formatDurationMs(context.now() - startedAt);
    const passed = exitCode === 0;
    const write = passed ? context.writeStdout : context.writeStderr;
    const line = passed
      ? `[desktop:check] PASS  ${stage.id} (${elapsed})`
      : `[desktop:check] FAIL  ${stage.id} (exit=${exitCode}, ${elapsed})`;
    _writeLine({ write, line });
    return exitCode;
  } catch (error: unknown) {
    const elapsed = _formatDurationMs(context.now() - startedAt);
    const detail = error instanceof Error ? error.message : String(error);
    _writeLine({
      write: context.writeStderr,
      line: `[desktop:check] FAIL  ${stage.id} (exit=1, ${elapsed}): ${detail}`,
    });
    return 1;
  }
}

async function _runStagesSerially(
  options: Readonly<{
    stages: readonly DesktopCheckStage[];
    index: number;
    context: Readonly<StageExecutionContext>;
  }>,
): Promise<number> {
  const currentStage = options.stages[options.index];
  if (currentStage === undefined) {
    return 0;
  }
  const exitCode = await _executeStageWithReporting({
    stage: currentStage,
    context: options.context,
  });
  return exitCode !== 0
    ? exitCode
    : _runStagesSerially({ ...options, index: options.index + 1 });
}

/**
 * Runs the local desktop verification stages serially and stops on the first
 * failure, returning its nonzero exit code (or `0` when every stage passes).
 *
 * Supports `--behavior-only` (desktop tests, Rust workspace checks, Windows
 * cross-compilation check, both macOS packaged launch runs, and release-guard
 * verification), `--mechanical-only` (repo format, type-check, lint, and
 * desktop type-check), or both groups by default. Used by the `desktop:check`
 * package script and tested with injected collaborators.
 */
export async function checkDesktop(
  args: readonly string[],
  options: Readonly<CheckDesktopOptions> = {},
): Promise<number> {
  const context = _makeStageContext(options);
  let mode: DesktopCheckMode;
  try {
    mode = _parseCheckDesktopArgs(args);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    _writeLine({
      write: context.writeStderr,
      line: `[desktop:check] ${message}`,
    });
    return 2;
  }
  const stages = _selectStagesForMode({ mode, repoRoot: context.repoRoot });
  const startedAt = context.now();
  const exitCode = await _runStagesSerially({ stages, index: 0, context });
  const elapsed = _formatDurationMs(context.now() - startedAt);
  const write = exitCode === 0 ? context.writeStdout : context.writeStderr;
  const line =
    exitCode === 0
      ? `[desktop:check] PASSED (${stages.length} stages, ${elapsed})`
      : `[desktop:check] FAILED (exit=${exitCode}, ${elapsed})`;
  _writeLine({ write, line });
  return exitCode;
}

if (_isDirectCliExecution()) {
  checkDesktop(process.argv.slice(2))
    .then((exitCode) => {
      process.exitCode = exitCode;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${sanitizeDriverText(message)}\n`);
      process.exitCode = 1;
    });
}
