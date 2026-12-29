/*
 * Pure unit tests for `checkDesktop` (fault short-circuiting, mode filtering,
 * serial stage dispatch, flag validation, and desktop TypeScript / Vitest /
 * package script coverage). Never runs native builds, app launches, or
 * deferred mechanical checks.
 */

import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkDesktop } from "../checkDesktop";
import type { CheckDesktopOptions, DesktopCheckCommand } from "../checkDesktop";
import type { BuildAndVerifyReleaseOptions } from "../driver/releaseGuard";

const DESKTOP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const EXPECTED_BEHAVIOR_STAGES = [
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

const EXPECTED_MECHANICAL_STAGES = [
  "format",
  "type-check",
  "lint",
  "type-check:desktop",
] as const;

type FaultKind = "scripts-ts" | "rust-warning" | "windows-only" | "unit-red";

const FAULT_TO_STAGE: Readonly<
  Record<FaultKind, { stageId: string; exitCode: number }>
> = {
  "scripts-ts": { stageId: "type-check:desktop", exitCode: 2 },
  "rust-warning": { stageId: "rust-clippy", exitCode: 101 },
  "windows-only": { stageId: "windows-check", exitCode: 101 },
  "unit-red": { stageId: "unit-tests", exitCode: 1 },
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

type RecordedInvocation = {
  stageId: string;
  command?: DesktopCheckCommand;
  launch?: { target: string; spec: string; repoRoot?: string };
  release?: BuildAndVerifyReleaseOptions;
};

type HarnessOptions = {
  args: readonly string[];
  failStageId?: string;
  failExitCode?: number;
  throwOnStageId?: string;
  throwError?: Error;
};

type HarnessResult = {
  exitCode: number;
  invocations: RecordedInvocation[];
  stdout: string;
  stderr: string;
};

function _identifyCommandStage(command: Readonly<DesktopCheckCommand>): string {
  const joined = `${command.command} ${command.args.join(" ")}`;
  return COMMAND_TO_STAGE_ID[joined] ?? `unknown:${joined}`;
}

function _evalStageFault(
  options: Readonly<{ harness: Readonly<HarnessOptions>; stageId: string }>,
): number {
  const { harness, stageId } = options;
  if (harness.throwOnStageId === stageId) {
    throw harness.throwError ?? new Error(`Simulated failure in ${stageId}`);
  }
  return harness.failStageId === stageId ? (harness.failExitCode ?? 1) : 0;
}

function _getStageIds(result: Readonly<HarnessResult>): string[] {
  return result.invocations.map((entry) => {
    return entry.stageId;
  });
}

function _makeStageStubs(
  options: Readonly<{
    harness: Readonly<HarnessOptions>;
    invocations: RecordedInvocation[];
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
    runAppFn: async (target, spec, runOptions) => {
      const stageId =
        target === "aarch64-apple-darwin"
          ? "mac-arm64-launch"
          : "mac-x86_64-launch";
      invocations.push({
        stageId,
        launch: { target, spec, repoRoot: runOptions?.repoRoot },
      });
      return _evalStageFault({ harness, stageId });
    },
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

async function _runHarness(
  options: Readonly<HarnessOptions>,
): Promise<HarnessResult> {
  const invocations: RecordedInvocation[] = [];
  let stdout = "";
  let stderr = "";
  let tick = 1000;
  const exitCode = await checkDesktop(options.args, {
    repoRoot: "/fake/repo",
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

describe("checkDesktop fault short-circuiting", () => {
  it.each(["scripts-ts", "rust-warning", "windows-only", "unit-red"] as const)(
    "returns nonzero and runs zero stages after a failing %s stage",
    async (fault) => {
      const target = FAULT_TO_STAGE[fault];
      const result = await _runHarness({
        args: [],
        failStageId: target.stageId,
        failExitCode: target.exitCode,
      });
      const stageIds = _getStageIds(result);
      const failureIndex = stageIds.indexOf(target.stageId);
      const stagesAfterFailure =
        failureIndex >= 0 ? stageIds.slice(failureIndex + 1) : stageIds;

      expect(result.exitCode).toBe(target.exitCode);
      expect(failureIndex).toBeGreaterThanOrEqual(0);
      expect(stagesAfterFailure).toEqual([]);
      expect(result.stderr).toContain(target.stageId);
    },
  );

  it("returns nonzero, sanitizes thrown errors, and stops before later stages", async () => {
    const result = await _runHarness({
      args: ["--behavior-only"],
      throwOnStageId: "mac-arm64-launch",
      throwError: new Error(
        "Failed at /Users/alice/private with Authorization: Bearer tok_secret_12345",
      ),
    });
    const stageIds = _getStageIds(result);

    expect(result.exitCode).not.toBe(0);
    expect(stageIds).not.toContain("mac-x86_64-launch");
    expect(stageIds).not.toContain("release-guard");
    expect(result.stderr).toContain("<home>");
    expect(result.stderr).not.toContain("/Users/alice");
    expect(result.stderr).not.toContain("tok_secret_12345");
  });

  it("returns nonzero when release-guard rejects a bundle", async () => {
    const result = await _runHarness({
      args: ["--behavior-only"],
      throwOnStageId: "release-guard",
      throwError: new Error("Release guard rejected bundle: driver crate"),
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("release-guard");
    expect(result.stderr).toContain("Release guard rejected bundle");
  });
});

describe("checkDesktop mode selection and stage commands", () => {
  it("runs all 9 behavior stages serially and skips mechanical checks in --behavior-only mode", async () => {
    const result = await _runHarness({ args: ["--behavior-only"] });
    const stageIds = _getStageIds(result);
    const findStage = (id: string) => {
      return result.invocations.find((entry) => {
        return entry.stageId === id;
      });
    };

    expect(result.exitCode).toBe(0);
    expect(stageIds).toEqual([...EXPECTED_BEHAVIOR_STAGES]);
    expect(
      EXPECTED_MECHANICAL_STAGES.some((id) => {
        return stageIds.includes(id);
      }),
    ).toBe(false);
    expect(findStage("windows-check")?.command).toEqual({
      command: "cargo",
      args: [
        "check",
        "--manifest-path",
        "src-tauri/Cargo.toml",
        "--all-targets",
        "--target",
        "x86_64-pc-windows-gnu",
      ],
      cwd: "/fake/repo/apps/desktop",
      env: {
        CC_x86_64_pc_windows_gnu: "x86_64-w64-mingw32-gcc",
        CXX_x86_64_pc_windows_gnu: "x86_64-w64-mingw32-g++",
        AR_x86_64_pc_windows_gnu: "x86_64-w64-mingw32-ar",
        CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER: "x86_64-w64-mingw32-gcc",
      },
    });
    expect(findStage("mac-arm64-launch")?.launch).toEqual({
      target: "aarch64-apple-darwin",
      spec: "tests/launch.spec.ts",
      repoRoot: "/fake/repo",
    });
    expect(findStage("mac-x86_64-launch")?.launch).toEqual({
      target: "x86_64-apple-darwin",
      spec: "tests/launch.spec.ts",
      repoRoot: "/fake/repo",
    });
    expect(findStage("release-guard")?.release).toEqual({
      target: "aarch64-apple-darwin",
      repoRoot: "/fake/repo",
    });
    expect(result.stdout).toContain("PASS");
    expect(result.stderr).toBe("");
  });

  it("runs only the 4 deferred mechanical stages from repo root in --mechanical-only mode", async () => {
    const result = await _runHarness({ args: ["--mechanical-only"] });
    const cwds = result.invocations.map((entry) => {
      return entry.command?.cwd;
    });

    expect(result.exitCode).toBe(0);
    expect(_getStageIds(result)).toEqual([...EXPECTED_MECHANICAL_STAGES]);
    expect(cwds).toEqual(Array(4).fill("/fake/repo"));
  });

  it("runs mechanical stages then behavior stages serially by default", async () => {
    const result = await _runHarness({ args: [] });

    expect(result.exitCode).toBe(0);
    expect(_getStageIds(result)).toEqual([
      ...EXPECTED_MECHANICAL_STAGES,
      ...EXPECTED_BEHAVIOR_STAGES,
    ]);
  });

  it("stops immediately when a macOS launch stage fails in --behavior-only mode", async () => {
    const result = await _runHarness({
      args: ["--behavior-only"],
      failStageId: "mac-arm64-launch",
      failExitCode: 3,
    });

    expect(result.exitCode).toBe(3);
    expect(_getStageIds(result)).toEqual(EXPECTED_BEHAVIOR_STAGES.slice(0, 7));
  });
});

describe("checkDesktop CLI flag validation", () => {
  it("rejects conflicting, unknown, or positional args and ignores leading --", async () => {
    const conflict = await _runHarness({
      args: ["--behavior-only", "--mechanical-only"],
    });
    const unknownFlag = await _runHarness({ args: ["--unknown"] });
    const positional = await _runHarness({ args: ["extra"] });
    const withSeparator = await _runHarness({
      args: ["--", "--behavior-only"],
    });

    expect(conflict.exitCode).not.toBe(0);
    expect(conflict.invocations).toEqual([]);
    expect(conflict.stderr).toMatch(/conflict|cannot combine/i);
    expect(unknownFlag.exitCode).not.toBe(0);
    expect(unknownFlag.invocations).toEqual([]);
    expect(unknownFlag.stderr).toContain("--unknown");
    expect(positional.exitCode).not.toBe(0);
    expect(positional.invocations).toEqual([]);
    expect(positional.stderr).toContain("extra");
    expect(withSeparator.exitCode).toBe(0);
    expect(_getStageIds(withSeparator)).toEqual([...EXPECTED_BEHAVIOR_STAGES]);
  });
});

describe("desktop TypeScript, Vitest, and package script coverage", () => {
  it("covers scripts, sync, wdio config, tests, and *.test.ts while keeping WDIO specs out of Vitest", async () => {
    const [rawMainTs, rawNodeTs, rawPackageJson, rawVitestConfig] =
      await Promise.all([
        readFile(resolve(DESKTOP_DIR, "tsconfig.json"), "utf8"),
        readFile(resolve(DESKTOP_DIR, "tsconfig.node.json"), "utf8"),
        readFile(resolve(DESKTOP_DIR, "package.json"), "utf8"),
        readFile(resolve(DESKTOP_DIR, "vitest.config.ts"), "utf8"),
      ]);
    const mainTs = JSON.parse(rawMainTs) as {
      include: string[];
      exclude: string[];
    };
    const nodeTs = JSON.parse(rawNodeTs) as {
      compilerOptions: { types?: string[]; lib?: string[] };
      include: string[];
      exclude: string[];
    };
    const pkg = JSON.parse(rawPackageJson) as {
      scripts: Record<string, string>;
    };
    const expectItems = (items: readonly string[]) => {
      return expect.arrayContaining([...items]);
    };

    expect(mainTs.include).toEqual(
      expectItems([
        "main/**/*",
        "preload/**/*",
        "sync/**/*",
        "types/**/*",
        "electrobun.config.ts",
      ]),
    );
    expect(nodeTs.include).toEqual(
      expectItems([
        "scripts/**/*",
        "sync/**/*",
        "tests/**/*",
        "vitest.config.ts",
        "wdio.conf.ts",
      ]),
    );
    expect(mainTs.exclude).not.toContain("**/*.test.ts");
    expect(nodeTs.exclude).not.toContain("**/*.test.ts");
    expect(nodeTs.compilerOptions.types).toEqual(
      expectItems(["node", "@wdio/globals/types", "@wdio/mocha-framework"]),
    );
    expect(nodeTs.compilerOptions.lib).toEqual(expectItems(["DOM"]));
    expect(pkg.scripts).toMatchObject({
      "desktop:check": "tsx scripts/checkDesktop.ts",
      test: "vitest run -c vitest.config.ts",
      "test:integration":
        "find main -name '*.integration.test.ts' -print0 | xargs -0 bun test",
    });
    expect(pkg.scripts["type-check"]).toContain("tsconfig.json");
    expect(pkg.scripts["type-check"]).toContain("tsconfig.node.json");
    expect(rawVitestConfig).not.toContain("tests/");
    expect(rawVitestConfig).not.toContain(".spec.ts");
  });
});
