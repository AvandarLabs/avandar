/**
 * Canonical build recipe constants and CMake argument builders for the native
 * DuckDB and spatial static kit. Hashing this module with its submodules,
 * `buildNativeKit.mjs`, and committed notice files invalidates the cache on
 * any build input change.
 */
import { fileURLToPath } from "node:url";

/**
 * Absolute path to this recipe module, located beside `buildNativeKit.mjs` and
 * `inputs.json` for computing kit cache digests.
 */
export const DEFAULT_RECIPE_PATH = fileURLToPath(import.meta.url);

export {
  FORBIDDEN_GEOS_HOST_ARCHIVES,
  GDAL_PATCHES,
  KIT_STATIC_ARCHIVES,
  OGR_DISABLED_DRIVERS,
  OGR_ENABLED_DRIVERS,
  OGR_NETWORK_DRIVERS,
  PROJ_PATCHES,
  REQUIRED_EXTENSIONS,
  REQUIRED_EXTENSION_CLASSES,
  REQUIRED_SYSTEM_LIBS,
  SQLITE_PUBLIC_DOMAIN_NOTICE,
} from "./recipeHelpers/constants.mjs";
export {
  makeBuildEnvFromHost,
  makeCommonCmakeArgs,
  makeExpectedLinkFlagsFromKitRoot,
  makeGdalCmakeArgs,
  makeGeosCmakeArgs,
  makeSqliteConfigHeader,
  writePrefixMapCmakeFile,
} from "./recipeHelpers/cmakeArgs.mjs";
export { neutralizeBuiltInPrefixPaths } from "./recipeHelpers/prefixNeutralization.mjs";
export {
  getExpectedLicenseEntriesFromInputs,
  getRecipeSha256,
} from "./recipeHelpers/licensesAndDigest.mjs";
