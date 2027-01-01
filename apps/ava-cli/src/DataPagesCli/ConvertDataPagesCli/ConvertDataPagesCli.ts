import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { CliTheme } from "@ava-cli/utils/CliTheme/CliTheme";
import { findRepoRoot } from "@ava-cli/utils/findRepoRoot";
import { Acclimate } from "@avandar/acclimate";
import type { CommandHelpSpec } from "@ava-cli/utils/CommandHelp/CommandHelp";

const COMMAND_NAME = "ava data-pages convert";

type ConvertFlags = {
  dryRun?: boolean;
  fromFile?: string;
  out?: string;
};

async function _run({
  dryRun,
  fromFile,
  out,
}: Readonly<ConvertFlags>): Promise<number> {
  if (dryRun !== true) {
    throw new Error("Only a dry run is available. Add --dry-run.");
  }
  if (!fromFile) {
    throw new Error(
      "Pass --from-file with the JSON file from exportDataPages.sql.",
    );
  }
  const repoRoot = findRepoRoot();
  if (repoRoot === undefined) {
    throw new Error("Run this command inside the repository.");
  }
  const args = [
    "vite-script",
    "scripts/dataPages/convertDataPagesDryRun.ts",
    "--from-file",
    resolve(fromFile),
    ...(out === undefined ? [] : ["--out", resolve(out)]),
  ];
  return new Promise((resolveExitCode, reject) => {
    const child = spawn("pnpm", args, { cwd: repoRoot, stdio: "inherit" });
    child.once("error", reject);
    child.once("close", (exitCode: number | null) => {
      return resolveExitCode(exitCode ?? 1);
    });
  });
}

/** Reviews the changes from converting pages in a saved export. */
export const ConvertDataPagesCli = Acclimate.createCli("convert")
  .description(
    "Read exported pages and write a report of what conversion would change.",
  )
  .addOption({
    name: "--dry-run",
    description: "Preview conversion without changing any pages.",
    required: false,
    type: "boolean",
  })
  .addOption({
    name: "--from-file",
    description: "The JSON file from exportDataPages.sql.",
    required: false,
    type: "string",
  })
  .addOption({
    name: "--out",
    description: "Report folder. Defaults to the export's folder.",
    required: false,
    type: "string",
  })
  .action(async (flags: Readonly<ConvertFlags>) => {
    try {
      process.exitCode = await _run(flags);
    } catch (error: unknown) {
      CliTheme.error({
        command: COMMAND_NAME,
        message: error instanceof Error ? error.message : String(error),
        hint: "Run `ava data-pages convert --help` for usage.",
      });
      process.exitCode = 1;
    }
  });

/** Help for `ava data-pages convert`. */
export const ConvertDataPagesHelp: CommandHelpSpec = {
  commandPath: ["data-pages", "convert"],
  cli: ConvertDataPagesCli,
  usage: [
    "ava data-pages convert --dry-run --from-file <export.json> [--out <folder>]",
  ],
  labels: { "--from-file": "<export.json>", "--out": "<folder>" },
  examples: [
    {
      label:
        "ava data-pages convert --dry-run --from-file ~/data-pages-dry-run/export.json",
      description: "Write a report on every exported page. Changes nothing.",
    },
  ],
};
