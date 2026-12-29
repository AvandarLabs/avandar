import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readNamedScriptExport } from "@etl/utils/readNamedScriptExport/readNamedScriptExport";
import type { PipelineDownloadConfig } from "@etl/EtlConfig/PipelineConfig.types";
import type { ListingDownloadScript } from "@etl/ListingDownload/ListingDownload.types";

/**
 * Imports the download script a pipeline config's `download` block names.
 * The script exports its function under the script file's base name:
 * `socrataListingDownload.ts` exports `socrataListingDownload`. A default
 * export is not read.
 *
 * @param options.download - The config's `download` block.
 * @param options.configDir - The config file's directory. The script's path is
 *   relative to it.
 * @returns The script.
 * @throws When the script cannot be imported, its file name is not a valid
 *   identifier, or it does not export a function named after its file's base
 *   name.
 */
export async function loadListingDownloadScript(
  options: Readonly<{ download: PipelineDownloadConfig; configDir: string }>,
): Promise<ListingDownloadScript> {
  const absolutePath = resolve(options.configDir, options.download.script);
  const module = (await import(
    /* @vite-ignore */ pathToFileURL(absolutePath).href
  )) as Readonly<Record<string, unknown>>;
  return readNamedScriptExport({
    module,
    absolutePath,
    signature: "({ listing, pageRows }) => download",
  }) as ListingDownloadScript;
}
