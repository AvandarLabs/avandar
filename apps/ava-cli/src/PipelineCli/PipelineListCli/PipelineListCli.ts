import { access, readdir } from "node:fs/promises";
import path from "node:path";
import { printError, printSuccess } from "@ava-cli/utils/cliOutput/cliOutput";
import { Acclimate } from "@avandar/acclimate";

type GetAvailablePipelineNamesOptions = Readonly<{
  pipelinesDirPath?: string;
}>;

async function _hasRunFile(directoryPath: string): Promise<boolean> {
  try {
    await access(path.join(directoryPath, "run.ts"));
    return true;
  } catch {
    return false;
  }
}

/** Returns available pipeline names. */
export async function getAvailablePipelineNames(
  options: GetAvailablePipelineNamesOptions = {},
): Promise<readonly string[]> {
  const pipelinesDirPath: string =
    options.pipelinesDirPath ??
    path.join(process.cwd(), "apps/pipeline-server/pipelines");
  const entries = await readdir(pipelinesDirPath, {
    withFileTypes: true,
  });

  const pipelines = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isDirectory()) {
        return undefined;
      }

      const directoryPath: string = path.join(pipelinesDirPath, entry.name);
      const hasRunFile: boolean = await _hasRunFile(directoryPath);
      return hasRunFile ? entry.name : undefined;
    }),
  );

  return pipelines
    .filter((pipelineName): pipelineName is string => {
      return pipelineName !== undefined;
    })
    .sort();
}

/** Runs pipeline list. */
export async function runPipelineList(
  options: GetAvailablePipelineNamesOptions = {},
): Promise<void> {
  try {
    const pipelines: readonly string[] =
      await getAvailablePipelineNames(options);

    if (pipelines.length === 0) {
      printSuccess("No pipelines found.");
      return;
    }

    printSuccess("Available pipelines:");
    pipelines.forEach((pipelineName) => {
      Acclimate.log(`\t${pipelineName}`);
    });
  } catch (error: unknown) {
    const message: string =
      error instanceof Error ? error.message : String(error);

    printError("Failed to list pipelines.");
    printError(message);
    throw error;
  }
}

/** Pipeline list CLI available to pipeline list CLI callers. */
export const PipelineListCli = Acclimate.createCli("list")
  .description("List all available pipelines.")
  .action(runPipelineList);
