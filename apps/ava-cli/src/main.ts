import { AvaEnv, DEFAULT_ENV_NAME } from "@ava-cli/AvaEnv/AvaEnv";
import {
  DATA_PAGES_COMMAND_HELP_SPECS,
  DataPagesCli,
} from "@ava-cli/DataPagesCli/DataPagesCli";
import { DevCli } from "@ava-cli/DevCli/DevCli";
import { NewBoilerplateCli } from "@ava-cli/DevCli/NewBoilerplateCli/NewBoilerplateCli";
import { PipelineCli } from "@ava-cli/PipelineCli/PipelineCli";
import { PluginCli } from "@ava-cli/PluginCli/PluginCli";
import { PolarCli } from "@ava-cli/PolarCli/PolarCli";
import { ReleaseCli } from "@ava-cli/ReleaseCli/ReleaseCli";
import {
  SUPABASE_COMMAND_HELP_SPECS,
  SupabaseCli,
} from "@ava-cli/SupabaseCli/SupabaseCli";
import { USER_COMMAND_HELP_SPECS, UserCli } from "@ava-cli/UserCli/UserCli";
import { assertCliIsUpToDate } from "@ava-cli/utils/assertCliIsUpToDate/assertCliIsUpToDate";
import { printError } from "@ava-cli/utils/cliOutput/cliOutput";
import { CommandHelp } from "@ava-cli/utils/CommandHelp/CommandHelp";
import { Acclimate } from "@avandar/acclimate";

// Declared globally rather than per command: pointing the CLI at a deployment
// is a property of the invocation, not of any one command. Acclimate propagates
// a global option down to every subcommand, so declaring here is what puts
// `--env` in each help screen and hands its parsed value to any action that
// wants it. The declaration is not what makes it accepted: Acclimate ignores an
// option nobody declared, which is why `AvaEnv.getEnvNameFromArgv` refuses the
// removed `--staging` and `--prod` itself.
//
// The entry point below reads `--env` off argv rather than from a parsed
// action, because the env file has to be chosen before any action runs.
const cli = Acclimate.createCli("ava")
  .addGlobalOption({
    name: "--env",
    description:
      "Load .env.<name> for this invocation, such as --env staging for " +
      ".env.staging or --env demo for .env.demo. Defaults to " +
      `${DEFAULT_ENV_NAME}, which loads .env.${DEFAULT_ENV_NAME}. Nothing is ` +
      "merged: a variable that file omits is absent.",
    required: false,
    defaultValue: DEFAULT_ENV_NAME,
    type: "string",
  })
  .addCommand("data-pages", DataPagesCli)
  .addCommand("dev", DevCli)
  .addCommand("new", NewBoilerplateCli)
  .addCommand("pipeline", PipelineCli)
  .addCommand("plugin", PluginCli)
  .addCommand("polar", PolarCli)
  .addCommand("release", ReleaseCli)
  .addCommand("supabase", SupabaseCli)
  .addCommand("user", UserCli);

// Acclimate runs a command's action for `--help` and drops flags it does not
// know, so commands with a help spec are handled first: help prints and exits
// before any check or side effect, and an unknown flag is refused rather than
// silently ignored. The root's own global options are part of every spec.
const commandHelpOptions = {
  argv: process.argv.slice(2),
  specs: [
    ...DATA_PAGES_COMMAND_HELP_SPECS,
    ...SUPABASE_COMMAND_HELP_SPECS,
    ...USER_COMMAND_HELP_SPECS,
  ],
  rootCli: cli,
};
const helpOutcome = CommandHelp.processArgv(commandHelpOptions);
if (helpOutcome !== "continue") {
  process.exit(helpOutcome === "printedHelp" ? 0 : 1);
}

// Nothing rebuilds `ava` automatically, so refuse to run stale code against the
// repository. Acclimate has no pre-command hook, so this guards the entry
// point.
if (!assertCliIsUpToDate()) {
  process.exit(1);
}

// File conversion runs offline. Other commands load exactly one env file
// before their action runs.
try {
  const envName = AvaEnv.getEnvNameFromArgv(commandHelpOptions.argv);
  const command = CommandHelp.findSpecFromArgv(commandHelpOptions)?.cli;
  if (command !== DataPagesCli.getCommandCli("convert")) {
    AvaEnv.load({ envName });
  }
} catch (error: unknown) {
  printError(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

Acclimate.run(cli);
