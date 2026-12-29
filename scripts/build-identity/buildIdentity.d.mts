/**
 * Returns true when `buildId` is a clean lowercase 40-character Git commit SHA.
 * Use this to validate release provenance before publishing or packaging.
 */
export function isCleanBuildId(buildId: string): boolean;

/**
 * Throws unless `buildId` is a clean lowercase 40-character Git commit SHA,
 * preventing dirty or unknown builds from being packaged as releases.
 */
export function assertCleanBuildId(buildId: string): string;

/**
 * Reads the reproducible build identity for `cwd`, returning a lowercase
 * 40-hex commit SHA, `<sha>-dirty` for uncommitted edits, or `local-unknown`
 * when Git provenance is unavailable. Validates an explicit `sourceSha` and
 * rejects mismatches against `HEAD` when `.git` is present.
 */
export function readBuildId(cwd: string, sourceSha?: string): string;

/**
 * Computes the `VITE_BUILD_ID` embedded by Vite from the checkout and
 * environment variables. Enforces a clean 40-hex SHA for CI production builds
 * and explicit clean-build checks while allowing dirty or unknown local and
 * Vitest runs.
 */
export function getViteBuildIdFromEnv(options: {
  cwd: string;
  mode: string;
  env: Readonly<Record<string, string | undefined>>;
}): string;
