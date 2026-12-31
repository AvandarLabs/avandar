import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { createPublishedFilesStore } from "@ava-cli/DataPagesCli/CopyFilesCli/createPublishedFilesStore/createPublishedFilesStore";
import { runCopyFiles } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";
import { CliTheme } from "@ava-cli/utils/CliTheme/CliTheme";
import { findRepoRoot } from "@ava-cli/utils/findRepoRoot";
import { Acclimate } from "@avandar/acclimate";
import type { MissingFilesList } from "@ava-cli/DataPagesCli/CopyFilesCli/runCopyFiles/runCopyFiles";
import type { CommandHelpSpec } from "@ava-cli/utils/CommandHelp/CommandHelp";

const COMMAND_NAME = "ava data-pages copy-files";

type CopyFilesFlags = {
  dryRun?: boolean;
  reverse?: boolean;
  cleanUp?: boolean;
};

/** Keeps the list from the run before the change for the run after it. */
function _createMissingFilesList(path: string): MissingFilesList {
  return {
    read: async () => {
      try {
        return (await readFile(path, "utf8")).split("\n").filter(Boolean);
      } catch {
        // Without a list, every missing file counts
        return [];
      }
    },
    write: async (lines) => {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, lines.join("\n"));
    },
  };
}

async function _run(flags: Readonly<CopyFilesFlags>): Promise<void> {
  if (flags.reverse === true && flags.cleanUp === true) {
    CliTheme.error({
      command: COMMAND_NAME,
      message: "Pass at most one of --reverse and --clean-up.",
      hint: "Nothing was changed. Run it again with one of them.",
    });
    process.exitCode = 1;
    return;
  }
  const mode = flags.reverse ? "reverse" : flags.cleanUp ? "cleanUp" : "copy";
  const repoRoot = findRepoRoot();
  if (repoRoot === undefined) {
    throw new Error("Run this command inside the repository.");
  }
  const envName = AvaEnv.getLoadedEnvName();
  const apiUrl = AvaEnv.requireVar("VITE_SUPABASE_API_URL").replace(/\/+$/, "");
  const writeLine = (text: string): void => {
    CliTheme.writeLine({ stream: process.stdout, text });
  };
  writeLine(`${COMMAND_NAME} on ${envName} (${apiUrl})`);
  process.exitCode = await runCopyFiles({
    mode,
    isDryRun: flags.dryRun === true,
    store: createPublishedFilesStore({
      apiUrl,
      adminKey: AvaEnv.requireVar("SUPABASE_SERVICE_ROLE_KEY"),
      visitorKey: AvaEnv.requireVar("VITE_SUPABASE_ANON_KEY"),
    }),
    missingFilesList: _createMissingFilesList(
      join(
        repoRoot,
        ".temp/data-pages-copy-files",
        `${envName}-missing-before-${mode === "reverse" ? "reverse" : "copy"}.txt`,
      ),
    ),
    writeLine,
  });
}

/** Copies published files to the folder of the new name, or back. */
export const CopyFilesCli = Acclimate.createCli("copy-files")
  .description(
    "Copy the files of every published page from dashboards/ to data-pages/, " +
      "compare them, and open the public ones as a visitor. Exits with 1 when " +
      "something stands in the way of going live.",
  )
  .addOption({
    name: "--dry-run",
    description: "Print what would be copied and deleted. Changes nothing.",
    required: false,
    type: "boolean",
  })
  .addOption({
    name: "--reverse",
    description: "Copy from data-pages/ back to dashboards/. Deletes nothing.",
    required: false,
    type: "boolean",
  })
  .addOption({
    name: "--clean-up",
    description:
      "Check every file again, then delete dashboards/ for good. Run it with " +
      "--dry-run first.",
    required: false,
    type: "boolean",
  })
  .action((flags: Readonly<CopyFilesFlags>) => {
    return _run(flags).catch((error: unknown) => {
      CliTheme.error({
        command: COMMAND_NAME,
        message: `The run stopped: ${
          error instanceof Error ? error.message : String(error)
        }`,
        hint:
          "Fix what it names, then run the same command again. It continues " +
          "from what is already stored.",
      });
      process.exitCode = 1;
    });
  });

/** Help for `ava data-pages copy-files`. */
export const CopyFilesHelp: CommandHelpSpec = {
  commandPath: ["data-pages", "copy-files"],
  cli: CopyFilesCli,
  usage: [
    "ava data-pages copy-files [--dry-run] [--reverse | --clean-up] [--env <name>]",
  ],
  examples: [
    {
      label: "ava data-pages copy-files --env staging --dry-run",
      description: "See what would be copied on staging.",
    },
  ],
};
