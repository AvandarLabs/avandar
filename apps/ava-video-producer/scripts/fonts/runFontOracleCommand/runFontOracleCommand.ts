import { spawnSync } from "node:child_process";
import { requireLicense } from "../../requireLicense";
import { ProducerCli } from "../../runProducerCommand/ProducerCli/ProducerCli.mjs";
import { FontOracleReference } from "../FontOracleReference";

await ProducerCli.prepare({
  commandName: "fonts:oracle",
  moduleUrl: import.meta.url,
});
requireLicense();
await FontOracleReference.requireExecutable(process.cwd());
const result: ReturnType<typeof spawnSync> = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "--import",
    "./scripts/yaml/registerYaml.ts",
    "--test",
    "--test-concurrency=1",
    ...process.argv.slice(2),
    "tests/font-oracle/fontOracleRepertoire.integration.test.ts",
    "tests/font-oracle/fontOraclePlacement.integration.test.ts",
    "tests/font-oracle/fontOracleVerticals.integration.test.ts",
  ],
  { stdio: "inherit" },
);
if (result.error) {
  throw result.error;
}
process.exitCode = result.status ?? 1;
