/*
 * Pure unit tests for `checkDesktop` (fault short-circuiting, mode filtering,
 * serial stage dispatch, launch evidence summaries, flag validation, and
 * desktop TypeScript / Vitest / package script coverage). Never runs native
 * builds, app launches, or mechanical checks.
 */

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  EXPECTED_BEHAVIOR_STAGES,
  EXPECTED_MECHANICAL_STAGES,
  getStageIdsFromResult,
  runCheckDesktopHarness,
} from "./checkDesktop.fixtures";

const DESKTOP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

type FaultKind = "scripts-ts" | "rust-warning" | "windows-only" | "unit-red";

const FAULT_TO_STAGE: Readonly<
  Record<FaultKind, { stageId: string; exitCode: number }>
> = {
  "scripts-ts": { stageId: "type-check:desktop", exitCode: 2 },
  "rust-warning": { stageId: "rust-clippy", exitCode: 101 },
  "windows-only": { stageId: "windows-check", exitCode: 101 },
  "unit-red": { stageId: "unit-tests", exitCode: 1 },
};

const tempDirs: string[] = [];

afterEach(async () => {
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("checkDesktop fault short-circuiting", () => {
  it.each(["scripts-ts", "rust-warning", "windows-only", "unit-red"] as const)(
    "returns nonzero and runs zero stages after a failing %s stage",
    async (fault) => {
      const target = FAULT_TO_STAGE[fault];
      const result = await runCheckDesktopHarness({
        args: [],
        failStageId: target.stageId,
        failExitCode: target.exitCode,
      });
      const stageIds = getStageIdsFromResult(result);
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
    const result = await runCheckDesktopHarness({
      args: ["--behavior-only"],
      throwOnStageId: "mac-arm64-launch",
      throwError: new Error(
        "Failed at /Users/alice/private with Authorization: Bearer tok_secret_12345",
      ),
    });
    const stageIds = getStageIdsFromResult(result);

    expect(result.exitCode).not.toBe(0);
    expect(stageIds).not.toContain("mac-x86_64-launch");
    expect(stageIds).not.toContain("release-guard");
    expect(result.stderr).toContain("<home>");
    expect(result.stderr).not.toContain("/Users/alice");
    expect(result.stderr).not.toContain("tok_secret_12345");
  });

  it("returns nonzero when release-guard rejects a bundle", async () => {
    const result = await runCheckDesktopHarness({
      args: ["--behavior-only"],
      throwOnStageId: "release-guard",
      throwError: new Error("Release guard rejected bundle: driver crate"),
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("release-guard");
    expect(result.stderr).toContain("Release guard rejected bundle");
  });

  it("preserves <repo>/... paths in stderr when release-guard throws an error referencing a repo file", async () => {
    const realRepoFile = resolve(DESKTOP_DIR, "scripts/driver/releaseGuard.ts");
    const result = await runCheckDesktopHarness({
      args: ["--behavior-only"],
      throwOnStageId: "release-guard",
      throwError: new Error(`Release guard rejected ${realRepoFile}`),
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(
      "<repo>/apps/desktop/scripts/driver/releaseGuard.ts",
    );
    expect(result.stderr).not.toContain(DESKTOP_DIR);
  });
});

describe("checkDesktop mode selection, summaries, and CLI flags", () => {
  it("runs all 9 behavior stages serially and skips mechanical checks in --behavior-only mode", async () => {
    const result = await runCheckDesktopHarness({ args: ["--behavior-only"] });
    const stageIds = getStageIdsFromResult(result);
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
    expect(findStage("mac-arm64-launch")?.launch).toMatchObject({
      target: "aarch64-apple-darwin",
      spec: "tests/launch.spec.ts",
      repoRoot: "/fake/repo",
    });
    expect(findStage("mac-arm64-launch")?.launch?.evidenceDir).toMatch(
      /^\/fake\/repo\/\.temp\/desktop-driver\/mac-arm64-launch-/,
    );
    expect(findStage("mac-x86_64-launch")?.launch?.evidenceDir).toMatch(
      /^\/fake\/repo\/\.temp\/desktop-driver\/mac-x86_64-launch-/,
    );
    expect(findStage("release-guard")?.release).toEqual({
      target: "aarch64-apple-darwin",
      repoRoot: "/fake/repo",
    });
    expect(result.stdout).toContain("PASS");
    expect(result.stderr).toBe("");
  });

  it("prints driver launch summaries to stdout on pass and stderr on failure", async () => {
    const repoRoot = await mkdtemp(join(tmpdir(), "avandar-check-desktop-"));
    tempDirs.push(repoRoot);
    const passRun = await runCheckDesktopHarness({
      args: ["--behavior-only"],
      repoRoot,
      evidenceByStage: {
        "mac-arm64-launch": {
          status: "passed",
          finalPhase: "complete",
          screenshotFile: "launch.png",
          screenshotBytes: 1234,
          activeState: "web-signin",
        },
      },
    });
    const failRun = await runCheckDesktopHarness({
      args: ["--behavior-only"],
      repoRoot,
      failStageId: "mac-arm64-launch",
      failExitCode: 3,
      evidenceByStage: {
        "mac-arm64-launch": {
          status: "failed",
          finalPhase: "launch",
          screenshotBytes: 0,
          screenshotReason: "no renderer frame",
          error: "process exited early",
          logs: ["startup crash line"],
        },
      },
    });

    expect(passRun.exitCode).toBe(0);
    expect(passRun.stdout).toContain("desktop-driver passed (exit=0)");
    expect(passRun.stdout).toContain(".temp/desktop-driver/mac-arm64-launch-");
    expect(passRun.stdout).toContain("launch.png (1234 bytes)");
    expect(failRun.exitCode).toBe(3);
    expect(getStageIdsFromResult(failRun)).toEqual(
      EXPECTED_BEHAVIOR_STAGES.slice(0, 7),
    );
    expect(failRun.stderr).toContain("desktop-driver failed (exit=3)");
    expect(failRun.stderr).toContain("phase: launch");
    expect(failRun.stderr).toContain("screenshot: none (no renderer frame)");
    expect(failRun.stderr).toContain("error: process exited early");
    expect(failRun.stderr).toContain("startup crash line");
  });

  it("runs mechanical stages only in --mechanical-only mode and both groups by default", async () => {
    const mechanical = await runCheckDesktopHarness({
      args: ["--mechanical-only"],
    });
    const full = await runCheckDesktopHarness({ args: [] });
    const cwds = mechanical.invocations.map((entry) => {
      return entry.command?.cwd;
    });

    expect(mechanical.exitCode).toBe(0);
    expect(getStageIdsFromResult(mechanical)).toEqual([
      ...EXPECTED_MECHANICAL_STAGES,
    ]);
    expect(cwds).toEqual(Array(4).fill("/fake/repo"));
    expect(full.exitCode).toBe(0);
    expect(getStageIdsFromResult(full)).toEqual([
      ...EXPECTED_MECHANICAL_STAGES,
      ...EXPECTED_BEHAVIOR_STAGES,
    ]);
  });

  it("rejects conflicting, unknown, or positional args and ignores leading --", async () => {
    const conflict = await runCheckDesktopHarness({
      args: ["--behavior-only", "--mechanical-only"],
    });
    const unknownFlag = await runCheckDesktopHarness({ args: ["--unknown"] });
    const positional = await runCheckDesktopHarness({ args: ["extra"] });
    const withSeparator = await runCheckDesktopHarness({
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
    expect(getStageIdsFromResult(withSeparator)).toEqual([
      ...EXPECTED_BEHAVIOR_STAGES,
    ]);
  });
});

describe("desktop TypeScript, Vitest, and package script coverage", () => {
  it("splits Bun, Node, and WDIO tsconfigs while keeping WDIO specs out of Vitest", async () => {
    const [rawMainTs, rawNodeTs, rawWdioTs, rawPkg, rawVitest] =
      await Promise.all([
        readFile(resolve(DESKTOP_DIR, "tsconfig.json"), "utf8"),
        readFile(resolve(DESKTOP_DIR, "tsconfig.node.json"), "utf8"),
        readFile(resolve(DESKTOP_DIR, "tsconfig.wdio.json"), "utf8"),
        readFile(resolve(DESKTOP_DIR, "package.json"), "utf8"),
        readFile(resolve(DESKTOP_DIR, "vitest.config.ts"), "utf8"),
      ]);
    type TsConfig = {
      compilerOptions: { types?: string[]; lib?: string[] };
      include: string[];
      exclude: string[];
    };
    const mainTs = JSON.parse(rawMainTs) as TsConfig;
    const nodeTs = JSON.parse(rawNodeTs) as TsConfig;
    const wdioTs = JSON.parse(rawWdioTs) as TsConfig;
    const pkg = JSON.parse(rawPkg) as { scripts: Record<string, string> };

    expect(mainTs.include).toEqual(
      expect.arrayContaining([
        "main/**/*",
        "preload/**/*",
        "sync/**/*",
        "types/**/*",
        "electrobun.config.ts",
      ]),
    );
    expect(mainTs.exclude).not.toContain("**/*.test.ts");
    expect(mainTs.exclude).toContain(
      "main/ipc/registerServerApiHandlers/registerServerApiHandlers.test.ts",
    );
    expect(nodeTs.include).toEqual([
      "scripts/**/*",
      "sync/**/*",
      "vitest.config.ts",
    ]);
    expect(nodeTs.compilerOptions.types).toEqual(["node"]);
    expect(nodeTs.compilerOptions.lib).toEqual(["ES2022"]);
    expect(wdioTs.include).toEqual(["tests/**/*", "wdio.conf.ts"]);
    expect(wdioTs.compilerOptions.types).toEqual([
      "node",
      "@wdio/globals/types",
      "@wdio/mocha-framework",
    ]);
    expect(wdioTs.compilerOptions.lib).toEqual(expect.arrayContaining(["DOM"]));
    expect(pkg.scripts).toMatchObject({
      "desktop:check": "tsx scripts/checkDesktop.ts",
      "type-check":
        "tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.node.json && tsc --noEmit -p tsconfig.wdio.json",
      test: "vitest run -c vitest.config.ts",
      "test:integration":
        "find main -name '*.integration.test.ts' -print0 | xargs -0 bun test",
    });
    expect(rawVitest).not.toContain("tests/");
    expect(rawVitest).not.toContain(".spec.ts");
  });
});
