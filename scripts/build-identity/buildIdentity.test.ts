/**
 * Behavioral tests for Git-backed build identity resolution and CI clean-SHA
 * enforcement.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertCleanBuildId,
  getViteBuildIdFromEnv,
  isCleanBuildId,
  readBuildId,
} from "./buildIdentity.mjs";

const tempDirs: string[] = [];

function _createTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "avandar-build-id-"));
  tempDirs.push(dir);
  return dir;
}

function _runIsolatedGit(
  options: Readonly<{ cwd: string; args: readonly string[] }>,
): string {
  return execFileSync(
    "git",
    ["-c", "core.hooksPath=/dev/null", ...options.args],
    {
      cwd: options.cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        PATH: process.env.PATH ?? "",
        GIT_CEILING_DIRECTORIES: path.dirname(options.cwd),
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_SYSTEM: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "Avandar Test",
        GIT_AUTHOR_EMAIL: "test@avandar.local",
        GIT_COMMITTER_NAME: "Avandar Test",
        GIT_COMMITTER_EMAIL: "test@avandar.local",
      },
    },
  ).trim();
}

function _initGitRepoWithCommit(): { repoDir: string; headSha: string } {
  const repoDir = _createTempDir();
  _runIsolatedGit({ cwd: repoDir, args: ["init"] });
  writeFileSync(path.join(repoDir, ".gitignore"), "*.ignored\n", "utf8");
  writeFileSync(path.join(repoDir, "tracked.txt"), "initial\n", "utf8");
  _runIsolatedGit({ cwd: repoDir, args: ["add", ".gitignore", "tracked.txt"] });
  _runIsolatedGit({ cwd: repoDir, args: ["commit", "-m", "initial commit"] });
  const headSha = _runIsolatedGit({
    cwd: repoDir,
    args: ["rev-parse", "HEAD"],
  });
  return { repoDir, headSha };
}

afterEach(() => {
  tempDirs.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("readBuildId", () => {
  it("returns the lowercase 40-hex commit SHA for a clean Git checkout", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();

    const buildId = readBuildId(repoDir);

    expect(buildId).toBe(headSha.toLowerCase());
    expect(buildId).toMatch(/^[0-9a-f]{40}$/);
  });

  it.each(["staged", "unstaged", "untracked"] as const)(
    "appends -dirty when the repository has %s changes",
    (changeKind) => {
      const { repoDir, headSha } = _initGitRepoWithCommit();

      if (changeKind === "staged") {
        writeFileSync(
          path.join(repoDir, "tracked.txt"),
          "staged edit\n",
          "utf8",
        );
        _runIsolatedGit({ cwd: repoDir, args: ["add", "tracked.txt"] });
      } else if (changeKind === "unstaged") {
        writeFileSync(
          path.join(repoDir, "tracked.txt"),
          "unstaged edit\n",
          "utf8",
        );
      } else {
        writeFileSync(
          path.join(repoDir, "untracked.txt"),
          "new file\n",
          "utf8",
        );
      }

      expect(readBuildId(repoDir)).toBe(`${headSha}-dirty`);
    },
  );

  it("ignores gitignored files when checking whether the checkout is dirty", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "scratch.ignored"), "temp\n", "utf8");

    expect(readBuildId(repoDir)).toBe(headSha);
  });

  it("returns local-unknown when no .git directory is present", () => {
    const nonGitDir = _createTempDir();

    const buildId = readBuildId(nonGitDir);

    expect(buildId).toBe("local-unknown");
    expect(isCleanBuildId(buildId)).toBe(false);
    expect(() => {
      assertCleanBuildId(buildId);
    }).toThrow();
  });

  it("returns the lowercase 40-hex sourceSha when .git is absent", () => {
    const nonGitDir = _createTempDir();
    const upperSha = "ABCDEF0123456789ABCDEF0123456789ABCDEF01";

    expect(readBuildId(nonGitDir, upperSha)).toBe(upperSha.toLowerCase());
  });

  it("still appends -dirty when .git is dirty and sourceSha matches HEAD", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");

    expect(readBuildId(repoDir, headSha.toUpperCase())).toBe(
      `${headSha}-dirty`,
    );
  });

  it("throws when .git is present and sourceSha mismatches HEAD", () => {
    const { repoDir } = _initGitRepoWithCommit();
    const mismatchedSha = "0000000000000000000000000000000000000000";

    expect(() => {
      readBuildId(repoDir, mismatchedSha);
    }).toThrow(/does not match/i);
  });

  it.each([
    "",
    "not-a-sha",
    "29d111c",
    "29d111c3e770560a736ea6425a1b1cc8d9825b69-dirty",
  ])("rejects invalid sourceSha %j", (invalidSha) => {
    const nonGitDir = _createTempDir();

    expect(() => {
      readBuildId(nonGitDir, invalidSha);
    }).toThrow(/invalid/i);
  });
});

describe("getViteBuildIdFromEnv", () => {
  it("throws on dirty checkouts during CI production builds", () => {
    const { repoDir } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");

    expect(() => {
      getViteBuildIdFromEnv({
        cwd: repoDir,
        mode: "production",
        env: { CI: "true" },
      });
    }).toThrow(/clean/i);
  });

  it("throws on local-unknown provenance during CI production builds", () => {
    const nonGitDir = _createTempDir();

    expect(() => {
      getViteBuildIdFromEnv({
        cwd: nonGitDir,
        mode: "production",
        env: { CI: "true" },
      });
    }).toThrow(/clean/i);
  });

  it("accepts a clean VERCEL_GIT_COMMIT_SHA in CI production builds without .git", () => {
    const nonGitDir = _createTempDir();
    const sha = "1234567890abcdef1234567890abcdef12345678";

    expect(
      getViteBuildIdFromEnv({
        cwd: nonGitDir,
        mode: "production",
        env: { CI: "true", VERCEL_GIT_COMMIT_SHA: sha },
      }),
    ).toBe(sha);
  });

  it("allows dirty and unknown provenance in Vitest test mode even in CI", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");
    const nonGitDir = _createTempDir();

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        mode: "test",
        env: { CI: "true" },
      }),
    ).toBe(`${headSha}-dirty`);

    expect(
      getViteBuildIdFromEnv({
        cwd: nonGitDir,
        mode: "test",
        env: { CI: "true" },
      }),
    ).toBe("local-unknown");
  });

  it("allows dirty checkouts for local production builds outside CI", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        mode: "production",
        env: {},
      }),
    ).toBe(`${headSha}-dirty`);
  });

  it("ignores a propagated dirty VITE_BUILD_ID in Vitest test mode", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        mode: "test",
        env: { VITE_BUILD_ID: `${headSha}-dirty` },
      }),
    ).toBe(`${headSha}-dirty`);
  });
});
