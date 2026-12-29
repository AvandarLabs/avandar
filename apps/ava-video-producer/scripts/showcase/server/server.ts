import { pathToFileURL } from "node:url";
import { requireLicense } from "../../requireLicense";
import { ProducerCli } from "../../runProducerCommand/ProducerCli/ProducerCli.mjs";
import { ShowcasePort } from "./ShowcasePort";

await ProducerCli.prepare({
  commandName: "showcase",
  moduleUrl: import.meta.url,
});

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.env.AVA_PRODUCER_WORKER_ENTRY = new URL(
    "./runShowcaseServer.ts",
    import.meta.url,
  ).href;
  // Both checks come before the server's many modules load.
  requireLicense();
  try {
    await ShowcasePort.assertAvailable();
  } catch (error) {
    ShowcasePort.reportFailure(error);
    process.exit(1);
  }
  await import("./runShowcaseServer.ts");
}
