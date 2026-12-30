/**
 * Entry point and public facade for building, caching, and validating native
 * DuckDB and spatial static kits for macOS targets.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runBuildCli } from "./kitBuild/cli.mjs";

export { buildKit } from "./kitBuild/buildKit.mjs";
export {
  DEFAULT_CACHE_DIR,
  DEFAULT_EXTENSIONS_CMAKE_PATH,
  DEFAULT_INPUTS_PATH,
  DUCKDB_VERSION,
} from "./kitBuild/constants.mjs";
export {
  loadAndValidateKitFromPath,
  validateKit,
} from "./kitBuild/kitValidation.mjs";
export { REQUIRED_EXTENSIONS } from "./recipeHelpers.mjs";
export { SUPPORTED_TARGETS } from "./toolchainHelpers.mjs";

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  await runBuildCli(process.argv.slice(2));
}
