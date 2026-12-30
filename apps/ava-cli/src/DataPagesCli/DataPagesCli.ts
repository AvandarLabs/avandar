import {
  CopyFilesCli,
  CopyFilesHelp,
} from "@ava-cli/DataPagesCli/CopyFilesCli/CopyFilesCli";
import { Acclimate } from "@avandar/acclimate";
import type { CommandHelpSpec } from "@ava-cli/utils/CommandHelp/CommandHelp";

/** Help specs for `ava data-pages` commands, which refuse unknown flags. */
export const DATA_PAGES_COMMAND_HELP_SPECS: CommandHelpSpec[] = [CopyFilesHelp];

/** A CLI for the files of published pages. */
export const DataPagesCli = Acclimate.createCli("data-pages")
  .description(
    "Manage the files of published pages. Commands target the local stack " +
      "unless --env names another.",
  )
  .addCommand("copy-files", CopyFilesCli);
