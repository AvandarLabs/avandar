/**
 * Entry point and public facade for offline hardened verification of native
 * DuckDB and spatial kits against the stock 1.5.5 reference fixture.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runVerifyCli } from "./verify/cli.mjs";

export {
  compileProbe,
  DEFAULT_PROBE_SOURCE_PATH,
  DEFAULT_PROBE_SQL_PATH,
  DEFAULT_SANDBOX_PROFILE_PATH,
  signAndInspectProbe,
} from "./probeRunnerHelpers.mjs";
export {
  DEFAULT_REFERENCE_PATH,
  DEFAULT_TOLERANCES,
} from "./verify/constants.mjs";
export { runSignedProbeVerification } from "./verify/probeVerification.mjs";
export {
  classifyProbeFailure,
  makeSafeProbeReport,
} from "./verify/reportFormatting.mjs";
export {
  generateStockReference,
  parseSqlQueries,
} from "./verify/stockReference.mjs";
export { verifyKit } from "./verify/verifyKit.mjs";

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  await runVerifyCli(process.argv.slice(2));
}
