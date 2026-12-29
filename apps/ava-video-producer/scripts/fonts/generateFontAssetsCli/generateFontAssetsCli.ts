import path from "node:path";
import { fileURLToPath } from "node:url";
import { CliOutput } from "../../runProducerCommand/CliOutput/CliOutput.mjs";
import { ProducerCli } from "../../runProducerCommand/ProducerCli/ProducerCli.mjs";
import { generateFontAssets } from "../generateFontAssets";

const commandName =
  process.argv[2] === "verify" ? "fonts:verify" : "fonts:generate";
// Package commands pass the action separately. Direct calls share public help.
const action = process.argv[2];
if (action === "generate" || action === "verify") {
  process.argv.splice(2, 1);
}
await ProducerCli.prepare({ commandName, moduleUrl: import.meta.url });
if (action !== "generate" && action !== "verify") {
  throw new Error("Invalid action: expected generate or verify");
}
const appRoot = fileURLToPath(new URL("../../../", import.meta.url));
const sourceIndex = process.argv.indexOf("--source-dir");
const pythonIndex = process.argv.indexOf("--python");
const manifest = await generateFontAssets({
  sourcesPath: path.join(appRoot, "scripts/fonts/sources.json"),
  sourceRoot: path.resolve(
    sourceIndex < 0 ? "scripts/fonts/.inputs" : process.argv[sourceIndex + 1]!,
  ),
  python: path.resolve(
    pythonIndex < 0
      ? "scripts/fonts/.venv/bin/python"
      : process.argv[pythonIndex + 1]!,
  ),
  outputRoot: appRoot,
  verify: action === "verify",
});
CliOutput.success(
  `${action === "verify" ? "Verified" : "Generated"} ${manifest.instances.length} pinned font instances.`,
);
