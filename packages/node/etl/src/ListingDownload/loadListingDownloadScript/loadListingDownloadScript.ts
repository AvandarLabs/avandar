import { parse, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { PipelineDownloadConfig } from "@etl/EtlConfig/PipelineConfig.types";
import type { ListingDownloadScript } from "@etl/ListingDownload/ListingDownload.types";

/**
 * Imports the download script a pipeline config's `download` block names.
 * The script exports its function under the script file's base name:
 * `socrataListingDownload.ts` exports `socrataListingDownload`. A default
 * export is not read.
 *
 * @param args.download - The config's `download` block.
 * @param args.configDir - The config file's directory. The script's path is
 *   relative to it.
 * @returns The script.
 * @throws When the script cannot be imported or does not export a function
 *   named after its file's base name.
 */
export async function loadListingDownloadScript(
  args: Readonly<{ download: PipelineDownloadConfig; configDir: string }>,
): Promise<ListingDownloadScript> {
  const absolutePath = resolve(args.configDir, args.download.script);
  const exportName = parse(absolutePath).name;
  const module = (await import(
    /* @vite-ignore */ pathToFileURL(absolutePath).href
  )) as Readonly<Record<string, unknown>>;
  const script = module[exportName];
  if (typeof script !== "function") {
    throw new Error(
      `${absolutePath} must export a function named ${exportName}: ({ listing, pageRows }) => download.`,
    );
  }
  return script as ListingDownloadScript;
}
