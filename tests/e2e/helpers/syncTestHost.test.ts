import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildSyncTestHostBinary,
  makeCargoBuildArgsFromSyncTestHostPaths,
  makeSyncTestHostPathsFromConfig,
} from "./syncTestHost";

const REPO_ROOT = "/workspace/avandar";
const DEFAULT_TARGET_DIR = join(
  REPO_ROOT,
  "packages/shared/sync/test-host/target",
);
const MANIFEST_PATH = join(
  REPO_ROOT,
  "packages/shared/sync/test-host/Cargo.toml",
);

describe("makeSyncTestHostPathsFromConfig", () => {
  it("uses the package target directory when CARGO_TARGET_DIR is blank", () => {
    const paths = makeSyncTestHostPathsFromConfig({
      repoRoot: REPO_ROOT,
      cargoTargetDir: "   ",
      platform: "darwin",
    });

    expect(paths).toEqual({
      repoRoot: REPO_ROOT,
      manifestPath: MANIFEST_PATH,
      targetDir: DEFAULT_TARGET_DIR,
      binaryPath: join(DEFAULT_TARGET_DIR, "debug", "sync-test-host"),
    });
  });

  it("points both targetDir and binaryPath at an absolute CARGO_TARGET_DIR", () => {
    const redirected = "/tmp/shared-cargo-target";
    const paths = makeSyncTestHostPathsFromConfig({
      repoRoot: REPO_ROOT,
      cargoTargetDir: redirected,
      platform: "linux",
    });

    expect(paths.targetDir).toBe(redirected);
    expect(paths.binaryPath).toBe(join(redirected, "debug", "sync-test-host"));
    expect(paths.binaryPath).not.toBe(
      join(DEFAULT_TARGET_DIR, "debug", "sync-test-host"),
    );
  });

  it("resolves a relative CARGO_TARGET_DIR against repoRoot", () => {
    const paths = makeSyncTestHostPathsFromConfig({
      repoRoot: REPO_ROOT,
      cargoTargetDir: ".cargo-cache/target",
      platform: "win32",
    });

    const expectedTargetDir = join(REPO_ROOT, ".cargo-cache/target");
    expect(paths.targetDir).toBe(expectedTargetDir);
    expect(paths.binaryPath).toBe(
      join(expectedTargetDir, "debug", "sync-test-host.exe"),
    );
  });
});

describe("buildSyncTestHostBinary", () => {
  it("passes --target-dir matching the returned redirected binaryPath", () => {
    const redirected = "/tmp/redirected-sync-target";
    const expectedBinary = join(redirected, "debug", "sync-test-host");
    const runCargo = vi.fn();
    const hasBinary = vi.fn((candidate: string) => {
      return candidate === expectedBinary;
    });

    const builtPath = buildSyncTestHostBinary({
      repoRoot: REPO_ROOT,
      cargoTargetDir: redirected,
      platform: "darwin",
      runCargo,
      hasBinary,
    });

    expect(builtPath).toBe(expectedBinary);
    expect(runCargo).toHaveBeenCalledWith({
      cwd: REPO_ROOT,
      args: makeCargoBuildArgsFromSyncTestHostPaths({
        manifestPath: MANIFEST_PATH,
        targetDir: redirected,
      }),
    });
    expect(runCargo).toHaveBeenCalledWith({
      cwd: REPO_ROOT,
      args: [
        "build",
        "--locked",
        "--manifest-path",
        MANIFEST_PATH,
        "--target-dir",
        redirected,
        "--bin",
        "sync-test-host",
      ],
    });
    expect(hasBinary).toHaveBeenCalledWith(expectedBinary);
  });

  it("throws when the redirected binary is missing even if a default binary exists", () => {
    const redirected = "/tmp/empty-sync-target";
    const staleDefaultBinary = join(
      DEFAULT_TARGET_DIR,
      "debug",
      "sync-test-host",
    );
    const hasBinary = vi.fn((candidate: string) => {
      return candidate === staleDefaultBinary;
    });

    expect(() => {
      return buildSyncTestHostBinary({
        repoRoot: REPO_ROOT,
        cargoTargetDir: redirected,
        platform: "darwin",
        runCargo: vi.fn(),
        hasBinary,
      });
    }).toThrow(
      `Missing sync-test-host binary at ${join(redirected, "debug", "sync-test-host")}.`,
    );
  });
});
