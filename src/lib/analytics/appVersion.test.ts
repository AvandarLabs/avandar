/**
 * Behavioral tests verifying Vite injects and defines VITE_APP_VERSION and
 * VITE_BUILD_ID consistently across Git checkouts and source archives.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import viteConfig from "../../../vite.config";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const BUILD_ID_PATTERN = /^(?:[0-9a-f]{40}(?:-dirty)?|local-unknown)$/;

function _stripDirtySuffix(buildId: string): string {
  return buildId.replace(/-dirty$/, "");
}

function _readExpectedBaseBuildId(repoRoot: string): string {
  if (existsSync(path.join(repoRoot, ".git"))) {
    return execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
      .trim()
      .toLowerCase();
  }
  const providerSha =
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.GITHUB_SHA?.trim();
  return providerSha ? providerSha.toLowerCase() : "local-unknown";
}

function _readPackageVersion(repoRoot: string): string {
  const packageJson = JSON.parse(
    readFileSync(path.join(repoRoot, "package.json"), "utf-8"),
  ) as { version: string };
  return packageJson.version;
}

describe("VITE_APP_VERSION and VITE_BUILD_ID", () => {
  it("matches the version in package.json", () => {
    expect(import.meta.env.VITE_APP_VERSION).toBe(
      _readPackageVersion(REPO_ROOT),
    );
  });

  it("injects a valid VITE_BUILD_ID matching the checkout or archive revision", () => {
    expect(import.meta.env.VITE_BUILD_ID).toMatch(BUILD_ID_PATTERN);
    expect(_stripDirtySuffix(import.meta.env.VITE_BUILD_ID)).toBe(
      _readExpectedBaseBuildId(REPO_ROOT),
    );
  });

  it("propagates VITE_APP_VERSION and a matching VITE_BUILD_ID in the root Vite define map", async () => {
    const resolvedConfig =
      typeof viteConfig === "function"
        ? await viteConfig({
            mode: "test",
            command: "serve",
            isSsrBuild: false,
            isPreview: false,
          })
        : await viteConfig;

    expect(resolvedConfig.define?.["import.meta.env.VITE_APP_VERSION"]).toBe(
      JSON.stringify(_readPackageVersion(REPO_ROOT)),
    );

    const definedBuildId = JSON.parse(
      resolvedConfig.define?.["import.meta.env.VITE_BUILD_ID"] ?? "null",
    ) as string;
    expect(definedBuildId).toMatch(BUILD_ID_PATTERN);
    expect(_stripDirtySuffix(definedBuildId)).toBe(
      _readExpectedBaseBuildId(REPO_ROOT),
    );
    expect(_stripDirtySuffix(import.meta.env.VITE_BUILD_ID)).toBe(
      _stripDirtySuffix(definedBuildId),
    );
  });
});
