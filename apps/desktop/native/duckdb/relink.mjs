/**
 * Entry point and public facade for LGPL GEOS relinking, Mach-O provenance
 * inspection, standalone GEOS rebuilds, and clean-build comparison.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getCliPathsFromArgv,
  sanitizeDiagnosticText,
} from "./probeRunnerHelpers.mjs";
import { runRelinkCli } from "./relink/cli.mjs";

export {
  getLinkedGeosFromBinary,
  linkedGeos,
} from "./relink/binaryProvenance.mjs";
export {
  compareCleanBuilds,
  getArtifactInventoryFromKit,
  getComponentInventoryFromKit,
} from "./relink/cleanBuildComparison.mjs";
export { runRelinkCli } from "./relink/cli.mjs";
export { buildGeosFromSource } from "./relink/buildGeosFromSource.mjs";
export { getGeosDigestFromPath } from "./relink/geosArchives.mjs";
export { relink } from "./relink/relinkProbe.mjs";

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const cliArgv = process.argv.slice(2);
  runRelinkCli(cliArgv).catch((error) => {
    const message = sanitizeDiagnosticText(
      error?.message ?? String(error),
      getCliPathsFromArgv(cliArgv),
    );
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
