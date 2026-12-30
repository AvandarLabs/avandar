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
 * rejects mismatches against `HEAD` when `.git` is present. Used during build
 * and packaging, such as Vite bundling and edge-function stamping, to embed
 * source provenance.
 */
export function readBuildId(cwd: string, sourceSha?: string): string;

/**
 * Extracts and validates a single lowercase 40-hex commit SHA from provider
 * environment variables (`VERCEL_GIT_COMMIT_SHA`, `GITHUB_SHA`), rejecting
 * conflicting or malformed values. Shared by Vite config loading and edge
 * function stamping so both paths agree on archive and CI provenance.
 */
export function getSourceShaFromEnv(
  env: Readonly<Record<string, string | undefined>>,
): string | undefined;

/**
 * Computes the `VITE_BUILD_ID` embedded by Vite from the checkout and provider
 * environment variables. Enforces a clean 40-hex SHA for `build` commands when
 * `CI` is enabled or `AVA_REQUIRE_CLEAN_BUILD_ID=1` is set, while keeping
 * `serve` runs and local builds permissive. A build hosted by Vercel reports
 * the commit Vercel supplies, even when Vercel modified the checkout.
 */
export function getViteBuildIdFromEnv(
  options: Readonly<{
    cwd: string;
    command: "build" | "serve";
    env: Readonly<Record<string, string | undefined>>;
  }>,
): string;
