import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const HEX_SHA_PATTERN = /^[0-9a-fA-F]{40}$/;
const CLEAN_BUILD_ID_PATTERN = /^[0-9a-f]{40}$/;
const LOCAL_UNKNOWN_BUILD_ID = "local-unknown";

function _normalizeSourceSha(sourceSha) {
  if (sourceSha === undefined) {
    return undefined;
  }
  if (typeof sourceSha !== "string" || !HEX_SHA_PATTERN.test(sourceSha)) {
    throw new Error(
      `Invalid sourceSha: expected a 40-character hexadecimal Git commit SHA, received "${String(sourceSha)}"`,
    );
  }
  return sourceSha.toLowerCase();
}

function _buildGitEnv(resolvedCwd) {
  const {
    GIT_DIR: _gitDir,
    GIT_WORK_TREE: _gitWorkTree,
    GIT_INDEX_FILE: _gitIndexFile,
    ...baseEnv
  } = process.env;
  const parentDir = path.dirname(resolvedCwd);
  return parentDir !== resolvedCwd
    ? {
        ...baseEnv,
        GIT_CEILING_DIRECTORIES: parentDir,
      }
    : baseEnv;
}

function _runGit({ cwd, args }) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: _buildGitEnv(cwd),
  });
}

function _readGitHeadSha(resolvedCwd) {
  try {
    const rawSha = _runGit({
      cwd: resolvedCwd,
      args: ["rev-parse", "--verify", "HEAD"],
    }).trim();
    return HEX_SHA_PATTERN.test(rawSha) ? rawSha.toLowerCase() : undefined;
  } catch {
    return undefined;
  }
}

function _hasGitDirtyWorktree(resolvedCwd) {
  const statusOutput = _runGit({
    cwd: resolvedCwd,
    args: [
      "--no-optional-locks",
      "status",
      "--porcelain=v1",
      "--untracked-files=normal",
    ],
  });
  return statusOutput.trim().length > 0;
}

function _assertSourceShaMatchesHead({ sourceSha, headSha }) {
  if (
    sourceSha !== undefined &&
    headSha !== undefined &&
    sourceSha !== headSha
  ) {
    throw new Error(
      `sourceSha ${sourceSha} does not match Git HEAD ${headSha}`,
    );
  }
}

// `VERCEL=1` alone is not enough: `vercel build` also sets it on a developer
// machine or inside a GitHub Actions job, where the checkout is ours.
function _isVercelHostedBuild(env) {
  return (
    env.VERCEL === "1" &&
    Boolean(env.VERCEL_GIT_COMMIT_SHA?.trim()) &&
    env.GITHUB_ACTIONS !== "true" &&
    env.AVA_REQUIRE_CLEAN_BUILD_ID !== "1"
  );
}

/**
 * Extracts and validates a single lowercase 40-hex commit SHA from provider
 * environment variables (`VERCEL_GIT_COMMIT_SHA`, `GITHUB_SHA`), rejecting
 * conflicting or malformed values. Shared by Vite config loading and edge
 * function stamping so both paths agree on archive and CI provenance.
 */
export function getSourceShaFromEnv(env) {
  const entries = ["VERCEL_GIT_COMMIT_SHA", "GITHUB_SHA"]
    .map((key) => {
      const rawValue = env[key];
      const trimmed = typeof rawValue === "string" ? rawValue.trim() : "";
      return trimmed.length > 0
        ? { key, sha: _normalizeSourceSha(trimmed) }
        : undefined;
    })
    .filter((entry) => {
      return entry !== undefined;
    });

  const first = entries[0];
  if (!first) {
    return undefined;
  }

  const conflict = entries.find((entry) => {
    return entry.sha !== first.sha;
  });
  if (conflict) {
    throw new Error(
      `Conflicting source SHAs in environment: ${first.key}=${first.sha}, ${conflict.key}=${conflict.sha}`,
    );
  }

  return first.sha;
}

/**
 * Returns true when `buildId` is a clean lowercase 40-character Git commit SHA.
 * Use this to validate release provenance before publishing or packaging.
 */
export function isCleanBuildId(buildId) {
  return typeof buildId === "string" && CLEAN_BUILD_ID_PATTERN.test(buildId);
}

/**
 * Throws unless `buildId` is a clean lowercase 40-character Git commit SHA,
 * preventing dirty or unknown builds from being packaged as releases.
 */
export function assertCleanBuildId(buildId) {
  if (!isCleanBuildId(buildId)) {
    throw new Error(
      `Expected a clean 40-character Git commit SHA build ID, received "${String(buildId)}"`,
    );
  }
  return buildId;
}

/**
 * Reads the reproducible build identity for `cwd`, returning a lowercase
 * 40-hex commit SHA, `<sha>-dirty` for uncommitted edits, or `local-unknown`
 * when Git provenance is unavailable. Validates an explicit `sourceSha` and
 * rejects mismatches against `HEAD` when `.git` is present. Used during build
 * and packaging, such as Vite bundling and edge-function stamping, to embed
 * source provenance.
 */
export function readBuildId(cwd, sourceSha) {
  const normalizedSourceSha = _normalizeSourceSha(sourceSha);
  const resolvedCwd = path.resolve(cwd);
  const hasGitEntry = existsSync(path.join(resolvedCwd, ".git"));

  if (!hasGitEntry) {
    return normalizedSourceSha ?? LOCAL_UNKNOWN_BUILD_ID;
  }

  const headSha = _readGitHeadSha(resolvedCwd);
  if (!headSha) {
    if (normalizedSourceSha !== undefined) {
      throw new Error(
        `Cannot verify sourceSha ${normalizedSourceSha}: Git HEAD is unavailable in ${resolvedCwd}`,
      );
    }
    return LOCAL_UNKNOWN_BUILD_ID;
  }

  _assertSourceShaMatchesHead({ sourceSha: normalizedSourceSha, headSha });

  try {
    const isDirty = _hasGitDirtyWorktree(resolvedCwd);
    return isDirty ? `${headSha}-dirty` : headSha;
  } catch {
    return LOCAL_UNKNOWN_BUILD_ID;
  }
}

/**
 * Computes the `VITE_BUILD_ID` embedded by Vite from the checkout and provider
 * environment variables. Enforces a clean 40-hex SHA for `build` commands when
 * `CI` is enabled or `AVA_REQUIRE_CLEAN_BUILD_ID=1` is set, while keeping
 * `serve` runs and local builds permissive. A build hosted by Vercel reports
 * the commit Vercel supplies, even when Vercel modified the checkout.
 */
export function getViteBuildIdFromEnv(options) {
  const { cwd, command, env } = options;
  if (command !== "build" && command !== "serve") {
    throw new Error(
      `Invalid Vite command: expected "build" or "serve", received "${String(command)}"`,
    );
  }

  const isCi = env.CI === "true" || env.CI === "1";
  const requiresCleanBuildId =
    command === "build" && (isCi || env.AVA_REQUIRE_CLEAN_BUILD_ID === "1");
  const resolvedCwd = path.resolve(cwd);
  const hasCheckout = existsSync(path.join(resolvedCwd, ".git"));
  const sourceSha =
    requiresCleanBuildId || !hasCheckout ? getSourceShaFromEnv(env) : undefined;

  if (
    sourceSha !== undefined &&
    command === "build" &&
    isCi &&
    _isVercelHostedBuild(env)
  ) {
    // Vercel writes its own files into the checkout before the build starts,
    // so `git status` there does not say whether the source was modified.
    _assertSourceShaMatchesHead({
      sourceSha,
      headSha: hasCheckout ? _readGitHeadSha(resolvedCwd) : undefined,
    });
    return sourceSha;
  }

  const buildId = readBuildId(resolvedCwd, sourceSha);

  return requiresCleanBuildId ? assertCleanBuildId(buildId) : buildId;
}
