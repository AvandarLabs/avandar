import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertCleanBuildId, readBuildId } from "./buildIdentity.mjs";

const FUNCTIONS_BUILD_IDENTITY_RELATIVE_PATH = path.join(
  "supabase",
  "functions",
  "_shared",
  "buildIdentity.ts",
);
const UNSTAMPED_MARKER_PATTERN =
  /^export const BUILD_ID: string = "local-unknown";(?=\r?$)/gm;
const LOCAL_UNKNOWN_LITERAL = "local-unknown";

function _isDirectExecution() {
  const entryPath = process.argv[1];
  if (!entryPath) {
    return false;
  }
  const resolvedEntry = path.resolve(entryPath);
  try {
    return (
      realpathSync(fileURLToPath(import.meta.url)) ===
      realpathSync(resolvedEntry)
    );
  } catch {
    return import.meta.url === pathToFileURL(resolvedEntry).href;
  }
}

/**
 * Replaces the unstamped sentinel in the shared edge-function build identity
 * module under `root` with a validated clean 40-hex commit SHA and verifies
 * the written file no longer contains the sentinel. Use during deployment
 * packaging immediately before bundling edge functions.
 */
export function stampFunctions(root, buildId) {
  if (typeof root !== "string" || root.trim().length === 0) {
    throw new Error(
      `Expected a non-empty root directory path, received "${String(root)}"`,
    );
  }

  const cleanBuildId = assertCleanBuildId(buildId);
  const targetPath = path.resolve(root, FUNCTIONS_BUILD_IDENTITY_RELATIVE_PATH);
  const source = readFileSync(targetPath, "utf8");
  const matches = source.match(UNSTAMPED_MARKER_PATTERN) ?? [];

  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly one unstamped BUILD_ID marker in ${targetPath}, found ${matches.length}`,
    );
  }

  const stampedExport = `export const BUILD_ID: string = "${cleanBuildId}";`;
  const stampedSource = source.replace(UNSTAMPED_MARKER_PATTERN, () => {
    return stampedExport;
  });

  if (
    !stampedSource.includes(stampedExport) ||
    stampedSource.includes(LOCAL_UNKNOWN_LITERAL)
  ) {
    throw new Error(
      `Stamped build identity verification failed for ${targetPath}`,
    );
  }

  writeFileSync(targetPath, stampedSource, "utf8");

  const writtenSource = readFileSync(targetPath, "utf8");
  if (
    !writtenSource.includes(stampedExport) ||
    writtenSource.includes(LOCAL_UNKNOWN_LITERAL)
  ) {
    throw new Error(
      `Stamped build identity verification failed after writing ${targetPath}`,
    );
  }
}

if (_isDirectExecution()) {
  const cwd = process.cwd();
  const sourceSha =
    process.env.GITHUB_SHA === "" ? undefined : process.env.GITHUB_SHA;
  // Compute provenance before stamping modifies the tracked module file.
  const buildId = assertCleanBuildId(readBuildId(cwd, sourceSha));
  stampFunctions(cwd, buildId);
}
