import { spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { requireLicense } from "../requireLicense";
import { ProducerCli } from "../runProducerCommand/ProducerCli/ProducerCli.mjs";
import {
  makeShowcasePathsFromAppRoot,
  type ShowcasePaths,
} from "../showcase/makeShowcasePathsFromAppRoot";
import { refreshPalette } from "../showcase/refreshPalette";
import { enumerateProducerTests } from "./enumerateProducerTests/enumerateProducerTests";
import { withStockTestBatches } from "./withStockTestBatches/withStockTestBatches";

requireLicense();
const appRoot: string = process.cwd();
// Tests read the generated gallery palette, directly or through a showcase
// fixture's copy of `src/`. Writing it before any test file starts keeps them
// independent of the order a parallel run starts them in. Later showcase
// builds compute the same bytes, so `refreshPalette` leaves the file alone.
const showcasePaths: ShowcasePaths = makeShowcasePathsFromAppRoot(appRoot);
await mkdir(showcasePaths.theme, { recursive: true });
await refreshPalette({
  root: appRoot,
  outputDirectory: showcasePaths.theme,
  paletteFile: showcasePaths.palette,
});
const files = await enumerateProducerTests(
  appRoot,
  process.env.AVA_PRODUCER_TEST_SHARD,
);
const options = process.argv.slice(2);
function _run(entries: readonly string[]): ReturnType<typeof spawnSync> {
  return spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--import",
      "./scripts/yaml/registerYaml.ts",
      "--test",
      ...options,
      ...entries,
    ],
    { stdio: "inherit" },
  );
}

// File-oriented options such as --test-shard and --watch need the original
// file list. Only batch plain suite runs and the CI concurrency option.
const canBatch = options.every((option) => {
  return option.startsWith("--test-concurrency=");
});
const result = canBatch
  ? withStockTestBatches(appRoot, files, _run)
  : _run(files);
if (result.error) {
  throw result.error;
}
process.exitCode = result.status ?? 1;
