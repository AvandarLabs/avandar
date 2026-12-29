import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const HEX_SHA_PATTERN = /^[0-9a-fA-F]{40}$/;
const CLEAN_BUILD_ID_PATTERN = /^[0-9a-f]{40}$/;
const DIRTY_BUILD_ID_PATTERN = /^[0-9a-f]{40}-dirty$/;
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
  if (parentDir !== resolvedCwd) {
    return {
      ...baseEnv,
      GIT_CEILING_DIRECTORIES: parentDir,
    };
  }
  return baseEnv;
}

function _runGit(resolvedCwd, args) {
  return execFileSync("git", args, {
    cwd: resolvedCwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: _buildGitEnv(resolvedCwd),
  });
}

function _readGitHeadSha(resolvedCwd) {
  try {
    const rawSha = _runGit(resolvedCwd, [
      "rev-parse",
      "--verify",
      "HEAD",
    ]).trim();
    if (!HEX_SHA_PATTERN.test(rawSha)) {
      return undefined;
    }
    return rawSha.toLowerCase();
  } catch {
    return undefined;
  }
}

function _hasGitDirtyWorktree(resolvedCwd) {
  const statusOutput = _runGit(resolvedCwd, [
    "status",
    "--porcelain=v1",
    "--untracked-files=normal",
  ]);
  return statusOutput.trim().length > 0;
}

function _pickSourceShaFromEnv(env) {
  const rawViteBuildId =
    typeof env.VITE_BUILD_ID === "string" ? env.VITE_BUILD_ID.trim() : "";
  // Vitest propagates `define["import.meta.env.VITE_BUILD_ID"]` into
  // `process.env.VITE_BUILD_ID` for child projects. Ignore an already-resolved
  // dirty or unknown value so `readBuildId` recomputes from the checkout.
  const viteBuildIdCandidate =
    rawViteBuildId.length > 0 &&
    rawViteBuildId !== LOCAL_UNKNOWN_BUILD_ID &&
    !DIRTY_BUILD_ID_PATTERN.test(rawViteBuildId)
      ? rawViteBuildId
      : undefined;

  const candidates = [
    viteBuildIdCandidate,
    env.VERCEL_GIT_COMMIT_SHA,
    env.GITHUB_SHA,
  ];
  return candidates
    .find((candidate) => {
      return typeof candidate === "string" && candidate.trim().length > 0;
    })
    ?.trim();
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
 * rejects mismatches against `HEAD` when `.git` is present.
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

  if (normalizedSourceSha !== undefined && normalizedSourceSha !== headSha) {
    throw new Error(
      `sourceSha ${normalizedSourceSha} does not match Git HEAD ${headSha}`,
    );
  }

  try {
    const isDirty = _hasGitDirtyWorktree(resolvedCwd);
    return isDirty ? `${headSha}-dirty` : headSha;
  } catch {
    return LOCAL_UNKNOWN_BUILD_ID;
  }
}

/**
 * Computes the `VITE_BUILD_ID` embedded by Vite from the checkout and
 * environment variables. Enforces a clean 40-hex SHA for CI production builds
 * and explicit clean-build checks while allowing dirty or unknown local and
 * Vitest runs.
 */
export function getViteBuildIdFromEnv(options) {
  const { cwd, mode, env } = options;
  const sourceSha = _pickSourceShaFromEnv(env);
  const buildId = readBuildId(cwd, sourceSha);
  const isCi = env.CI === "true" || env.CI === "1";
  const requiresCleanBuildId =
    mode !== "test" &&
    ((isCi && mode === "production") || env.AVA_REQUIRE_CLEAN_BUILD_ID === "1");

  if (requiresCleanBuildId) {
    return assertCleanBuildId(buildId);
  }

  return buildId;
}
