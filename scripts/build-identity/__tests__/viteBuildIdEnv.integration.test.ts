/**
 * Behavioral tests for Vite build identity environment enforcement and root
 * Vite config command handling.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import viteConfig from "../../../vite.config";
import { getViteBuildIdFromEnv } from "../buildIdentity.mjs";

const tempDirs: string[] = [];

function _createTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "avandar-vite-build-id-"));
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

function _modifyCheckoutLikeHost(repoDir: string): void {
  writeFileSync(path.join(repoDir, "tracked.txt"), "rewritten\n", "utf8");
  writeFileSync(path.join(repoDir, "host-output.json"), "{}\n", "utf8");
}

afterEach(() => {
  vi.unstubAllEnvs();
  tempDirs.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("getViteBuildIdFromEnv", () => {
  it("throws on dirty checkouts during CI build commands", () => {
    const { repoDir } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");

    expect(() => {
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "build",
        env: { CI: "true" },
      });
    }).toThrow(/clean/i);
  });

  it("throws on local-unknown provenance during CI build commands", () => {
    const nonGitDir = _createTempDir();

    expect(() => {
      getViteBuildIdFromEnv({
        cwd: nonGitDir,
        command: "build",
        env: { CI: "true" },
      });
    }).toThrow(/clean/i);
  });

  it("accepts a clean VERCEL_GIT_COMMIT_SHA in CI build commands without .git", () => {
    const nonGitDir = _createTempDir();
    const sha = "1234567890abcdef1234567890abcdef12345678";

    expect(
      getViteBuildIdFromEnv({
        cwd: nonGitDir,
        command: "build",
        env: { CI: "true", VERCEL_GIT_COMMIT_SHA: sha },
      }),
    ).toBe(sha);
  });

  it("allows dirty and unknown provenance during serve commands even in CI", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");
    const nonGitDir = _createTempDir();

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "serve",
        env: { CI: "true" },
      }),
    ).toBe(`${headSha}-dirty`);

    expect(
      getViteBuildIdFromEnv({
        cwd: nonGitDir,
        command: "serve",
        env: { CI: "true" },
      }),
    ).toBe("local-unknown");
  });

  it("allows dirty checkouts for local build commands outside CI", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "build",
        env: {},
      }),
    ).toBe(`${headSha}-dirty`);
  });

  it("returns HEAD for serve runs in CI even when GITHUB_SHA differs from HEAD", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    const otherSha = "0".repeat(40);

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "serve",
        env: { CI: "true", GITHUB_SHA: otherSha },
      }),
    ).toBe(headSha);
  });

  it("throws on build runs in CI when GITHUB_SHA differs from HEAD", () => {
    const { repoDir } = _initGitRepoWithCommit();
    const otherSha = "0".repeat(40);

    expect(() => {
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "build",
        env: { CI: "true", GITHUB_SHA: otherSha },
      });
    }).toThrow(/does not match/i);
  });

  it("ignores a propagated clean or dirty VITE_BUILD_ID during serve runs", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    const otherSha = "0".repeat(40);

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "serve",
        env: { VITE_BUILD_ID: otherSha },
      }),
    ).toBe(headSha);

    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");
    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "serve",
        env: { VITE_BUILD_ID: `${otherSha}-dirty` },
      }),
    ).toBe(`${headSha}-dirty`);
  });

  it("enforces clean builds when AVA_REQUIRE_CLEAN_BUILD_ID=1 is set outside CI", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    const nonGitDir = _createTempDir();

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "build",
        env: { AVA_REQUIRE_CLEAN_BUILD_ID: "1" },
      }),
    ).toBe(headSha);

    expect(() => {
      getViteBuildIdFromEnv({
        cwd: nonGitDir,
        command: "build",
        env: { AVA_REQUIRE_CLEAN_BUILD_ID: "1" },
      });
    }).toThrow(/clean/i);

    writeFileSync(path.join(repoDir, "untracked.txt"), "dirty\n", "utf8");
    expect(() => {
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "build",
        env: { AVA_REQUIRE_CLEAN_BUILD_ID: "1" },
      });
    }).toThrow(/clean/i);

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "serve",
        env: { AVA_REQUIRE_CLEAN_BUILD_ID: "1" },
      }),
    ).toBe(`${headSha}-dirty`);
  });

  it("uses the Vercel commit when Vercel modified its own checkout", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    _modifyCheckoutLikeHost(repoDir);

    [headSha, ` ${headSha.toUpperCase()} `].forEach((providerSha) => {
      expect(
        getViteBuildIdFromEnv({
          cwd: repoDir,
          command: "build",
          env: { CI: "1", VERCEL: "1", VERCEL_GIT_COMMIT_SHA: providerSha },
        }),
      ).toBe(headSha);
    });
  });

  it("uses the Vercel commit when the Vercel checkout has no readable HEAD", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    rmSync(path.join(repoDir, ".git", "HEAD"));

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "build",
        env: { CI: "1", VERCEL: "1", VERCEL_GIT_COMMIT_SHA: headSha },
      }),
    ).toBe(headSha);
  });

  it.each([
    {
      label: "differs from HEAD",
      env: { VERCEL_GIT_COMMIT_SHA: "0".repeat(40) },
      expectedError: /does not match/i,
    },
    {
      label: "is malformed",
      env: { VERCEL_GIT_COMMIT_SHA: "main" },
      expectedError: /invalid sourceSha/i,
    },
    {
      label: "conflicts with GITHUB_SHA",
      env: {
        VERCEL_GIT_COMMIT_SHA: "0".repeat(40),
        GITHUB_SHA: "1".repeat(40),
      },
      expectedError: /conflicting/i,
    },
    {
      label: "is empty",
      env: { VERCEL_GIT_COMMIT_SHA: "" },
      expectedError: /clean/i,
    },
  ])(
    "rejects a modified Vercel checkout when its commit $label",
    ({ env, expectedError }) => {
      const { repoDir } = _initGitRepoWithCommit();
      _modifyCheckoutLikeHost(repoDir);

      expect(() => {
        getViteBuildIdFromEnv({
          cwd: repoDir,
          command: "build",
          env: { CI: "1", VERCEL: "1", ...env },
        });
      }).toThrow(expectedError);
    },
  );

  it.each([
    { label: "GitHub Actions", env: { GITHUB_ACTIONS: "true", VERCEL: "1" } },
    {
      label: "AVA_REQUIRE_CLEAN_BUILD_ID=1",
      env: { AVA_REQUIRE_CLEAN_BUILD_ID: "1", VERCEL: "1" },
    },
    { label: "CI without VERCEL=1", env: {} },
  ])(
    "keeps rejecting modified checkouts under $label despite a Vercel commit",
    ({ env }) => {
      const { repoDir, headSha } = _initGitRepoWithCommit();
      _modifyCheckoutLikeHost(repoDir);

      expect(() => {
        getViteBuildIdFromEnv({
          cwd: repoDir,
          command: "build",
          env: { CI: "true", VERCEL_GIT_COMMIT_SHA: headSha, ...env },
        });
      }).toThrow(/clean/i);
    },
  );

  it("marks modified checkouts dirty when Vercel variables are set outside CI", () => {
    const { repoDir, headSha } = _initGitRepoWithCommit();
    _modifyCheckoutLikeHost(repoDir);

    expect(
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "build",
        env: { VERCEL: "1", VERCEL_GIT_COMMIT_SHA: headSha },
      }),
    ).toBe(`${headSha}-dirty`);
  });

  it("rejects an unknown Vite command instead of falling back to permissive mode", () => {
    const { repoDir } = _initGitRepoWithCommit();

    expect(() => {
      getViteBuildIdFromEnv({
        cwd: repoDir,
        command: "preview" as "build",
        env: { CI: "true" },
      });
    }).toThrow(/invalid vite command/i);
  });

  it.each(["production", "staging", "test"] as const)(
    "enforces clean provenance in vite.config.ts for command build in %s mode under CI",
    async (mode) => {
      vi.stubEnv("CI", "true");
      vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "a".repeat(40));
      vi.stubEnv("GITHUB_SHA", "b".repeat(40));

      const invoke =
        typeof viteConfig === "function"
          ? viteConfig({
              command: "build",
              mode,
              isSsrBuild: false,
              isPreview: false,
            })
          : viteConfig;

      await expect(Promise.resolve(invoke)).rejects.toThrow(/conflicting/i);
    },
  );

  it("allows vite.config.ts test serve runs in CI when GITHUB_SHA differs from HEAD", async () => {
    vi.stubEnv("CI", "true");
    vi.stubEnv("GITHUB_SHA", "0".repeat(40));
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "");

    const resolvedConfig =
      typeof viteConfig === "function"
        ? await viteConfig({
            command: "serve",
            mode: "test",
            isSsrBuild: false,
            isPreview: false,
          })
        : await viteConfig;

    expect(resolvedConfig.define?.["import.meta.env.VITE_BUILD_ID"]).toMatch(
      /^"(?:[0-9a-f]{40}(?:-dirty)?|local-unknown)"$/,
    );
  });
});
