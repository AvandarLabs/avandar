/** Tests Cargo target resolution and binary lookup for the sync test host. */
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { SyncTestHostBuild } from "./SyncTestHostBuild";

const REPO_ROOT = resolve("/workspace/avandar");
const DEFAULT_TARGET_DIR = resolve(
  REPO_ROOT,
  "packages/shared/sync/test-host/target",
);
const MANIFEST_PATH = resolve(
  REPO_ROOT,
  "packages/shared/sync/test-host/Cargo.toml",
);

describe("SyncTestHostBuild.makeSyncTestHostPathsFromConfig", () => {
  it("uses the package target directory when CARGO_TARGET_DIR is blank", () => {
    const paths = SyncTestHostBuild.makeSyncTestHostPathsFromConfig({
      repoRoot: REPO_ROOT,
      cargoTargetDir: "   ",
      platform: "darwin",
    });

    expect(paths).toEqual({
      repoRoot: REPO_ROOT,
      manifestPath: MANIFEST_PATH,
      targetDir: DEFAULT_TARGET_DIR,
      binaryPath: resolve(DEFAULT_TARGET_DIR, "debug", "sync-test-host"),
    });
  });

  it("points both targetDir and binaryPath at an absolute CARGO_TARGET_DIR", () => {
    const redirected = resolve("/tmp/shared-cargo-target");
    const paths = SyncTestHostBuild.makeSyncTestHostPathsFromConfig({
      repoRoot: REPO_ROOT,
      cargoTargetDir: redirected,
      platform: "linux",
    });

    expect(paths.targetDir).toBe(redirected);
    expect(paths.binaryPath).toBe(
      resolve(redirected, "debug", "sync-test-host"),
    );
    expect(paths.binaryPath).not.toBe(
      resolve(DEFAULT_TARGET_DIR, "debug", "sync-test-host"),
    );
  });

  it("resolves a relative CARGO_TARGET_DIR against repoRoot", () => {
    const paths = SyncTestHostBuild.makeSyncTestHostPathsFromConfig({
      repoRoot: REPO_ROOT,
      cargoTargetDir: ".cargo-cache/target",
      platform: "win32",
    });

    const expectedTargetDir = resolve(REPO_ROOT, ".cargo-cache/target");
    expect(paths.targetDir).toBe(expectedTargetDir);
    expect(paths.binaryPath).toBe(
      resolve(expectedTargetDir, "debug", "sync-test-host.exe"),
    );
  });

  it("preserves surrounding spaces in a nonblank CARGO_TARGET_DIR", () => {
    const paths = SyncTestHostBuild.makeSyncTestHostPathsFromConfig({
      repoRoot: REPO_ROOT,
      cargoTargetDir: " cargo-target ",
      platform: "linux",
    });

    expect(paths.targetDir).toBe(resolve(REPO_ROOT, " cargo-target "));
  });
});

describe("SyncTestHostBuild.buildSyncTestHostBinary", () => {
  it("passes --target-dir matching the returned redirected binaryPath", () => {
    const redirected = resolve("/tmp/redirected-sync-target");
    const expectedBinary = resolve(redirected, "debug", "sync-test-host");
    const runCargo = vi.fn();
    const hasBinary = vi.fn((candidate: string) => {
      return candidate === expectedBinary;
    });

    const builtPath = SyncTestHostBuild.buildSyncTestHostBinary({
      repoRoot: REPO_ROOT,
      cargoTargetDir: redirected,
      platform: "darwin",
      runCargo,
      hasBinary,
    });

    expect(builtPath).toBe(expectedBinary);
    expect(runCargo).toHaveBeenCalledWith({
      cwd: REPO_ROOT,
      args: SyncTestHostBuild.makeCargoBuildArgsFromSyncTestHostPaths({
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
    const redirected = resolve("/tmp/empty-sync-target");
    const staleDefaultBinary = resolve(
      DEFAULT_TARGET_DIR,
      "debug",
      "sync-test-host",
    );
    const hasBinary = vi.fn((candidate: string) => {
      return candidate === staleDefaultBinary;
    });

    expect(() => {
      return SyncTestHostBuild.buildSyncTestHostBinary({
        repoRoot: REPO_ROOT,
        cargoTargetDir: redirected,
        platform: "darwin",
        runCargo: vi.fn(),
        hasBinary,
      });
    }).toThrow(
      `Missing sync-test-host binary at ${resolve(redirected, "debug", "sync-test-host")}.`,
    );
  });
});
