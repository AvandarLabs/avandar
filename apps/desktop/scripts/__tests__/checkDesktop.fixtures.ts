/*
 * Shared injectable stage harness and stage-ID constants for
 * `checkDesktop.test.ts`.
 */

import { checkDesktop } from "../checkDesktop";
import {
  makeInitialEvidence,
  writeEvidenceReport,
} from "../driver/driverEvidenceHelpers";
import type { CheckDesktopOptions, DesktopCheckCommand } from "../checkDesktop";
import type { DriverRunEvidence } from "../driver/driverEvidenceHelpers";
import type { BuildAndVerifyReleaseOptions } from "../driver/releaseGuard";

/** Ordered behavior stage identifiers expected in `--behavior-only` mode. */
export const EXPECTED_BEHAVIOR_STAGES = [
  "unit-tests",
  "integration-tests",
  "rust-test",
  "rust-fmt",
  "rust-clippy",
  "windows-check",
  "mac-arm64-launch",
  "mac-x86_64-launch",
  "release-guard",
] as const;

/** Ordered mechanical stage identifiers expected in `--mechanical-only`. */
export const EXPECTED_MECHANICAL_STAGES = [
  "format",
  "type-check",
  "lint",
  "type-check:desktop",
] as const;

/** Recorded stage invocation captured by `runCheckDesktopHarness`. */
export type RecordedCheckInvocation = {
  stageId: string;
  command?: DesktopCheckCommand;
  launch?: {
    target: string;
    spec: string;
    repoRoot?: string;
    evidenceDir?: string;
  };
  release?: BuildAndVerifyReleaseOptions;
};

/** Options controlling synthetic faults and evidence in the test harness. */
export type CheckDesktopHarnessOptions = {
  args: readonly string[];
  repoRoot?: string;
  failStageId?: string;
  failExitCode?: number;
  throwOnStageId?: string;
  throwError?: Error;
  evidenceByStage?: Readonly<Record<string, Partial<DriverRunEvidence>>>;
};

/** Output captured from one `runCheckDesktopHarness` execution. */
export type CheckDesktopHarnessResult = {
  exitCode: number;
  invocations: RecordedCheckInvocation[];
  stdout: string;
  stderr: string;
};

const COMMAND_TO_STAGE_ID: Readonly<Record<string, string>> = {
  "pnpm format": "format",
  "pnpm type-check": "type-check",
  "pnpm lint": "lint",
  "pnpm type-check:desktop": "type-check:desktop",
  "pnpm --filter @avandar/desktop test": "unit-tests",
  "pnpm --filter @avandar/desktop test:integration": "integration-tests",
  "pnpm --filter @avandar/desktop cargo:test": "rust-test",
  "pnpm --filter @avandar/desktop cargo:fmt": "rust-fmt",
  "pnpm --filter @avandar/desktop cargo:clippy": "rust-clippy",
  "cargo check --manifest-path src-tauri/Cargo.toml --all-targets --target x86_64-pc-windows-gnu":
    "windows-check",
};

function _identifyCommandStage(command: Readonly<DesktopCheckCommand>): string {
  const joined = `${command.command} ${command.args.join(" ")}`;
  return COMMAND_TO_STAGE_ID[joined] ?? `unknown:${joined}`;
}

function _evalStageFault(
  options: Readonly<{
    harness: Readonly<CheckDesktopHarnessOptions>;
    stageId: string;
  }>,
): number {
  const { harness, stageId } = options;
  if (harness.throwOnStageId === stageId) {
    throw harness.throwError ?? new Error(`Simulated failure in ${stageId}`);
  }
  return harness.failStageId === stageId ? (harness.failExitCode ?? 1) : 0;
}

async function _writeSyntheticLaunchEvidence(
  options: Readonly<{
    evidenceDir: string | undefined;
    target: string;
    spec: string;
    patch: Partial<DriverRunEvidence> | undefined;
  }>,
): Promise<void> {
  if (options.patch === undefined || options.evidenceDir === undefined) {
    return;
  }
  const base = makeInitialEvidence({
    target: options.target,
    flavor: "driver",
    spec: options.spec,
    port: 4444,
  });
  await writeEvidenceReport({
    evidenceDir: options.evidenceDir,
    evidence: { ...base, ...options.patch },
  });
}

function _makeRunAppStub(
  options: Readonly<{
    harness: Readonly<CheckDesktopHarnessOptions>;
    invocations: RecordedCheckInvocation[];
  }>,
): NonNullable<CheckDesktopOptions["runAppFn"]> {
  const { harness, invocations } = options;
  return async (target, spec, runOptions) => {
    const stageId =
      target === "aarch64-apple-darwin"
        ? "mac-arm64-launch"
        : "mac-x86_64-launch";
    invocations.push({
      stageId,
      launch: {
        target,
        spec,
        repoRoot: runOptions?.repoRoot,
        evidenceDir: runOptions?.evidenceDir,
      },
    });
    await _writeSyntheticLaunchEvidence({
      evidenceDir: runOptions?.evidenceDir,
      target,
      spec,
      patch: harness.evidenceByStage?.[stageId],
    });
    return _evalStageFault({ harness, stageId });
  };
}

function _makeStageStubs(
  options: Readonly<{
    harness: Readonly<CheckDesktopHarnessOptions>;
    invocations: RecordedCheckInvocation[];
  }>,
): Pick<
  CheckDesktopOptions,
  "runCommand" | "runAppFn" | "buildAndVerifyReleaseFn"
> {
  const { harness, invocations } = options;
  return {
    runCommand: async (command) => {
      const stageId = _identifyCommandStage(command);
      invocations.push({ stageId, command: { ...command } });
      return _evalStageFault({ harness, stageId });
    },
    runAppFn: _makeRunAppStub(options),
    buildAndVerifyReleaseFn: async (releaseOptions) => {
      invocations.push({ stageId: "release-guard", release: releaseOptions });
      if (_evalStageFault({ harness, stageId: "release-guard" }) !== 0) {
        throw new Error("Release guard failed");
      }
      return {
        bundlePath: "/fake/repo/apps/desktop/build/Avandar.app",
        executablePath:
          "/fake/repo/apps/desktop/build/Avandar.app/Contents/MacOS/Avandar",
      };
    },
  };
}

/** Extracts ordered stage identifiers from a harness result. */
export function getStageIdsFromResult(
  result: Readonly<CheckDesktopHarnessResult>,
): string[] {
  return result.invocations.map((entry) => {
    return entry.stageId;
  });
}

/** Runs `checkDesktop` with injected stage stubs and captured IO streams. */
export async function runCheckDesktopHarness(
  options: Readonly<CheckDesktopHarnessOptions>,
): Promise<CheckDesktopHarnessResult> {
  const invocations: RecordedCheckInvocation[] = [];
  let stdout = "";
  let stderr = "";
  let tick = 1000;
  const exitCode = await checkDesktop(options.args, {
    repoRoot: options.repoRoot ?? "/fake/repo",
    now: () => {
      tick += 25;
      return tick;
    },
    writeStdout: (text) => {
      stdout += text;
    },
    writeStderr: (text) => {
      stderr += text;
    },
    ..._makeStageStubs({ harness: options, invocations }),
  });
  return { exitCode, invocations, stdout, stderr };
}
