import {
  ConvertDataPagesCli,
  ConvertDataPagesHelp,
} from "@ava-cli/DataPagesCli/ConvertDataPagesCli/ConvertDataPagesCli";
import {
  CopyFilesCli,
  CopyFilesHelp,
} from "@ava-cli/DataPagesCli/CopyFilesCli/CopyFilesCli";
import { Acclimate } from "@avandar/acclimate";
import type { CommandHelpSpec } from "@ava-cli/utils/CommandHelp/CommandHelp";

/** Help specs for `ava data-pages` commands, which refuse unknown flags. */
export const DATA_PAGES_COMMAND_HELP_SPECS: CommandHelpSpec[] = [
  ConvertDataPagesHelp,
  CopyFilesHelp,
];

/** Manages published page files and reviews conversion of saved pages. */
export const DataPagesCli = Acclimate.createCli("data-pages")
  .description(
    "Manage published files and convert older pages. Commands that reach a " +
      "stack target the local one unless --env names another.",
  )
  .addCommand("convert", ConvertDataPagesCli)
  .addCommand("copy-files", CopyFilesCli);
