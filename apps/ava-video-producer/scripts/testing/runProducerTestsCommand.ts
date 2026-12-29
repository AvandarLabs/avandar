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
import { getTestCost } from "./getTestCost/getTestCost";
import { getTestLanes } from "./getTestLanes/getTestLanes";
import { getTestShard } from "./getTestShard/getTestShard";
import { makeTestGroups } from "./makeTestGroups/makeTestGroups";
import { withTestEntries } from "./withTestEntries/withTestEntries";

requireLicense();
const appRoot: string = process.cwd();
// Tests read the generated gallery palette, directly or through a showcase
// fixture's copy of it. Writing it before any test file starts keeps them
// independent of the order a parallel run starts them in. Later showcase
// builds compute the same bytes, so `refreshPalette` leaves the file alone.
const showcasePaths: ShowcasePaths = makeShowcasePathsFromAppRoot(appRoot);
await mkdir(showcasePaths.theme, { recursive: true });
await refreshPalette({
  root: appRoot,
  outputDirectory: showcasePaths.theme,
  paletteFile: showcasePaths.palette,
});
const shard = process.env.AVA_PRODUCER_TEST_SHARD;
const files = await enumerateProducerTests(appRoot);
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
// file list. Only plain suite runs and the CI concurrency option share
// processes between files.
const canShareProcesses = options.every((option) => {
  return option.startsWith("--test-concurrency=");
});
const result = canShareProcesses
  ? withTestEntries({
      root: appRoot,
      groups: getTestShard({
        items: makeTestGroups({
          files,
          lanes: getTestLanes({ root: appRoot, files }),
        }),
        shard,
        getCost: (group) => {
          return getTestCost(group.files);
        },
      }),
      run: _run,
    })
  : _run(
      getTestShard({
        items: files,
        shard,
        getCost: (file) => {
          return getTestCost([file]);
        },
      }),
    );
if (result.error) {
  throw result.error;
}
process.exitCode = result.status ?? 1;
