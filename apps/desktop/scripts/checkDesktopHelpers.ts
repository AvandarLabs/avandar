/*
 * CLI flag parsing, serial stage builders, duration formatting, and
 * signal-aware subprocess execution helpers for `checkDesktop`.
 */

import { spawn } from "node:child_process";
import { resolve } from "node:path";
import type { DriverTargetTriple } from "./driver/driverStageHelpers";

/** Execution mode selected for `desktop:check`. */
export type DesktopCheckMode = "all" | "behavior-only" | "mechanical-only";

/** Subprocess invocation descriptor for a shell-free command stage. */
export type DesktopCheckCommand = {
  command: string;
  args: string[];
  cwd: string;
  env?: Record<string, string>;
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

const MAC_BUNDLE_STAGES: readonly DesktopCheckStage[] = [
  {
    id: "mac-arm64-launch",
    group: "behavior",
    kind: "driver-launch",
    target: "aarch64-apple-darwin",
    spec: "tests/launch.spec.ts",
  },
  {
    id: "mac-x86_64-launch",
    group: "behavior",
    kind: "driver-launch",
    target: "x86_64-apple-darwin",
    spec: "tests/launch.spec.ts",
  },
  {
    id: "release-guard",
    group: "behavior",
    kind: "release-guard",
    target: "aarch64-apple-darwin",
  },
];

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
  return [
    ...pnpmStages,
    {
      id: "windows-check",
      group: "behavior",
      kind: "command",
      command: {
        command: "cargo",
        args: [...WINDOWS_CHECK_ARGS],
        cwd: resolve(repoRoot, "apps/desktop"),
        env: { ...WINDOWS_MINGW_ENV },
      },
    },
    ...MAC_BUNDLE_STAGES,
  ];
}

function _getSignalExitCode(
  options: Readonly<{
    forwardedSignal: NodeJS.Signals | undefined;
    exitSignal: NodeJS.Signals | undefined;
    exitCode: number | undefined;
  }>,
): number {
  const active = options.forwardedSignal ?? options.exitSignal;
  if (active === "SIGINT") {
    return 130;
  }
  if (active === "SIGTERM") {
    return 143;
  }
  return options.exitSignal !== undefined ? 1 : (options.exitCode ?? 1);
}

/** Parses CLI flags accepted by `desktop:check` into a validated mode. */
export function parseCheckDesktopArgs(
  args: readonly string[],
): DesktopCheckMode {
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

/** Builds the ordered list of check stages for a given mode and repo root. */
export function makeStagesFromDesktopCheckMode(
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

/** Formats a nonnegative millisecond duration for CLI stage summaries. */
export function formatDesktopCheckDuration(durationMs: number): string {
  const clamped = Math.max(0, durationMs);
  return clamped < 1000 ? `${clamped}ms` : `${(clamped / 1000).toFixed(2)}s`;
}

function _attachChildSignalForwarders(
  options: Readonly<{
    killChild: (signal: NodeJS.Signals) => void;
    onForwarded: (signal: NodeJS.Signals) => void;
  }>,
): () => void {
  const forward = (signal: NodeJS.Signals): void => {
    options.onForwarded(signal);
    try {
      options.killChild(signal);
    } catch {
      return;
    }
  };
  const onSigInt = (): void => {
    forward("SIGINT");
  };
  const onSigTerm = (): void => {
    forward("SIGTERM");
  };
  process.on("SIGINT", onSigInt);
  process.on("SIGTERM", onSigTerm);
  return () => {
    process.off("SIGINT", onSigInt);
    process.off("SIGTERM", onSigTerm);
  };
}

/**
 * Spawns one command stage with inherited stdio, forwards `SIGINT`/`SIGTERM`
 * to the child for the duration of the run, and resolves with its exit code.
 */
export function spawnDesktopCheckCommand(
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
    let forwardedSignal: NodeJS.Signals | undefined;
    const cleanup = _attachChildSignalForwarders({
      killChild: (signal) => {
        child.kill(signal);
      },
      onForwarded: (signal) => {
        forwardedSignal = signal;
      },
    });
    child.once("error", (error) => {
      cleanup();
      rejectPromise(error);
    });
    child.once("exit", (exitCode, exitSignal) => {
      cleanup();
      resolvePromise(
        _getSignalExitCode({
          forwardedSignal,
          exitSignal: exitSignal ?? undefined,
          exitCode: exitCode ?? undefined,
        }),
      );
    });
  });
}
