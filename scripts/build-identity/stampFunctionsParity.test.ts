/**
 * Behavioral tests verifying Vite build identity resolution and the edge
 * function stamp CLI agree on archive provider SHA selection and conflicts.
 */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getViteBuildIdFromEnv } from "./buildIdentity.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const STAMP_SCRIPT = path.join(
  REPO_ROOT,
  "scripts/build-identity/stampFunctions.mjs",
);
const BUILD_IDENTITY_REL = "supabase/functions/_shared/buildIdentity.ts";

const tempDirs: string[] = [];

function _createTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "avandar-stamp-parity-"));
  tempDirs.push(dir);
  return dir;
}

function _copyBuildIdentityFixture(targetRoot: string): void {
  const destination = path.join(targetRoot, BUILD_IDENTITY_REL);
  mkdirSync(path.dirname(destination), { recursive: true });
  copyFileSync(path.join(REPO_ROOT, BUILD_IDENTITY_REL), destination);
}

function _readBuildIdentity(rootDir: string): string {
  return readFileSync(path.join(rootDir, BUILD_IDENTITY_REL), "utf8");
}

function _runStampCli(
  options: Readonly<{
    cwd: string;
    extraEnv: Readonly<Record<string, string | undefined>>;
  }>,
): string {
  const extra = Object.entries(options.extraEnv).filter(
    (entry): entry is [string, string] => {
      return entry[1] !== undefined;
    },
  );
  return execFileSync(process.execPath, [STAMP_SCRIPT], {
    cwd: options.cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      PATH: process.env.PATH ?? "",
      GIT_CEILING_DIRECTORIES: path.dirname(options.cwd),
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_SYSTEM: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      ...Object.fromEntries(extra),
    },
  });
}

afterEach(() => {
  tempDirs.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("Vite and stamp CLI provenance parity", () => {
  it("rejects conflicting provider SHAs in both Vite config and stamp CLI without modifying the marker", () => {
    const nonGitDir = _createTempDir();
    _copyBuildIdentityFixture(nonGitDir);
    const env = {
      CI: "true",
      GITHUB_SHA: "a".repeat(40),
      VERCEL_GIT_COMMIT_SHA: "b".repeat(40),
    };

    expect(() => {
      getViteBuildIdFromEnv({ cwd: nonGitDir, command: "build", env });
    }).toThrow(/conflicting/i);
    expect(() => {
      _runStampCli({ cwd: nonGitDir, extraEnv: env });
    }).toThrow();
    expect(_readBuildIdentity(nonGitDir)).toContain("local-unknown");
  });

  it.each([
    {
      label: "stale VITE_BUILD_ID alongside GITHUB_SHA",
      env: {
        CI: "true",
        GITHUB_SHA: "a".repeat(40),
        VITE_BUILD_ID: "b".repeat(40),
      },
    },
    {
      label: "matching case-differing provider SHAs",
      env: {
        CI: "true",
        VERCEL_GIT_COMMIT_SHA: "A".repeat(40),
        GITHUB_SHA: "a".repeat(40),
      },
    },
    {
      label: "single VERCEL_GIT_COMMIT_SHA",
      env: {
        CI: "true",
        VERCEL_GIT_COMMIT_SHA: "a".repeat(40),
      },
    },
  ])(
    "resolves the same lowercase SHA in Vite and stamp CLI for $label",
    ({ env }) => {
      const shaA = "a".repeat(40);
      const nonGitDir = _createTempDir();
      _copyBuildIdentityFixture(nonGitDir);

      expect(
        getViteBuildIdFromEnv({ cwd: nonGitDir, command: "build", env }),
      ).toBe(shaA);
      _runStampCli({ cwd: nonGitDir, extraEnv: env });
      expect(_readBuildIdentity(nonGitDir)).toContain(
        `export const BUILD_ID: string = "${shaA}";`,
      );
    },
  );
});
