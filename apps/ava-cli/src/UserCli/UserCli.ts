import {
  UserDeleteCli,
  UserDeleteHelp,
} from "@ava-cli/UserCli/UserDeleteCli/UserDeleteCli";
import { Acclimate } from "@avandar/acclimate";
import type { CommandHelpSpec } from "@ava-cli/utils/CommandHelp/CommandHelp";

/** Help specs for `ava user` commands, which also refuse unknown flags. */
export const USER_COMMAND_HELP_SPECS: CommandHelpSpec[] = [UserDeleteHelp];

/** A CLI for managing Avandar users. */
export const UserCli = Acclimate.createCli("user")
  .description(
    "Manage Avandar users. Commands target the local stack unless --env " +
      "names another.",
  )
  .addCommand("delete", UserDeleteCli);
