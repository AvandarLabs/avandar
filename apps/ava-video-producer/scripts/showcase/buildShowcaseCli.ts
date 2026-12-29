import { pathToFileURL } from "node:url";
import { requireLicense } from "../requireLicense";
import { ProducerCli } from "../runProducerCommand/ProducerCli/ProducerCli.mjs";

await ProducerCli.prepare({
  commandName: "motion:build",
  moduleUrl: import.meta.url,
});

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.env.AVA_PRODUCER_WORKER_ENTRY = new URL(
    "./runBuildShowcase.ts",
    import.meta.url,
  ).href;
  // Checked before the command's many modules load.
  requireLicense();
  await import("./runBuildShowcase.ts");
}
