/**
 * Shared path and version constants for the native DuckDB kit builder.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Directory containing the native DuckDB build scripts and manifests. */
export const MODULE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const REPO_ROOT = path.resolve(MODULE_DIR, "../../../..");

/**
 * The only DuckDB release this toolchain supports. Use it to reject kits
 * built from another release or to label results captured from stock DuckDB.
 */
export const DUCKDB_VERSION = "1.5.5";

/**
 * Default directory for downloaded source archives and built kits, used when
 * a caller passes no `cacheDir`. Pass it explicitly to reuse the local kits,
 * for example in tests that run offline.
 */
export const DEFAULT_CACHE_DIR = path.join(
  REPO_ROOT,
  ".temp",
  "desktop-duckdb",
);

/**
 * Default manifest of pinned source archives, digests, and build options.
 * Builds read it when a caller passes no `inputsPath`, for example to find
 * and verify the GEOS source archive.
 */
export const DEFAULT_INPUTS_PATH = path.join(MODULE_DIR, "inputs.json");

/**
 * Default CMake configuration that selects the extensions statically linked
 * into a kit. Its contents are part of the input digest, so editing this file
 * produces a new cache entry.
 */
export const DEFAULT_EXTENSIONS_CMAKE_PATH = path.join(
  MODULE_DIR,
  "extensions.cmake",
);

/** Poll interval while waiting for a concurrent same-key build lock. */
export const LOCK_POLL_MS = 250;

/** Age threshold before reclaiming an ownerless or corrupt lock entry. */
export const STALE_OWNERLESS_LOCK_MS = 5000;

/** Maximum wait duration before aborting on a contended build lock. */
export const LOCK_TIMEOUT_MS = 60 * 60 * 1000;
