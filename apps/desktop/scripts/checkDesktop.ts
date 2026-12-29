import { realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  formatDesktopCheckDuration,
  makeStagesFromDesktopCheckMode,
  parseCheckDesktopArgs,
  spawnDesktopCheckCommand,
} from "./checkDesktopHelpers";
import { sanitizeDriverText } from "./driver/driverEvidenceHelpers";
import { buildAndVerifyRelease } from "./driver/releaseGuard";
import {
  formatCliRunSummary,
  readEvidenceReport,
  runApp,
} from "./driver/runApp";
import type {
  DesktopCheckCommand,
  DesktopCheckMode,
  DesktopCheckStage,
} from "./checkDesktopHelpers";

export type { DesktopCheckCommand, DesktopCheckMode, DesktopCheckStage };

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

function _makeStageContext(
  options: Readonly<CheckDesktopOptions>,
): StageExecutionContext {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  return {
    repoRoot: options.repoRoot ?? resolve(currentDir, "../../.."),
    runStage: options.runStage,
    runCommand: options.runCommand ?? spawnDesktopCheckCommand,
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

async function _runDriverLaunchStage(
  options: Readonly<{
    stage: Extract<DesktopCheckStage, { kind: "driver-launch" }>;
    context: Readonly<StageExecutionContext>;
  }>,
): Promise<number> {
  const { stage, context } = options;
  const runDirName = `${stage.id}-${context.now()}-${process.pid}`;
  const evidenceDir = resolve(
    context.repoRoot,
    ".temp/desktop-driver",
    runDirName,
  );
  const exitCode = await context.runAppFn(stage.target, stage.spec, {
    repoRoot: context.repoRoot,
    evidenceDir,
  });
  const evidence = await readEvidenceReport(evidenceDir);
  const summary = formatCliRunSummary({
    evidence,
    exitCode,
    evidenceDir,
    repoRoot: context.repoRoot,
  });
  if (exitCode === 0) {
    context.writeStdout(summary);
  } else {
    context.writeStderr(summary);
  }
  return exitCode;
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
    return _runDriverLaunchStage({ stage, context });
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
    const elapsed = formatDesktopCheckDuration(context.now() - startedAt);
    const passed = exitCode === 0;
    const write = passed ? context.writeStdout : context.writeStderr;
    const line = passed
      ? `[desktop:check] PASS  ${stage.id} (${elapsed})`
      : `[desktop:check] FAIL  ${stage.id} (exit=${exitCode}, ${elapsed})`;
    _writeLine({ write, line });
    return exitCode;
  } catch (error: unknown) {
    const elapsed = formatDesktopCheckDuration(context.now() - startedAt);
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
    mode = parseCheckDesktopArgs(args);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    _writeLine({
      write: context.writeStderr,
      line: `[desktop:check] ${message}`,
    });
    return 2;
  }
  const stages = makeStagesFromDesktopCheckMode({
    mode,
    repoRoot: context.repoRoot,
  });
  const startedAt = context.now();
  const exitCode = await _runStagesSerially({ stages, index: 0, context });
  const elapsed = formatDesktopCheckDuration(context.now() - startedAt);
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
