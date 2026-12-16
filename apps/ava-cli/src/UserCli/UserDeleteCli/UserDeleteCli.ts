import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { createPolarSdkFromEnv } from "@ava-cli/PolarCli/PolarClient/createPolarCliClient";
import { createPolarSubscriptionRevoker } from "@ava-cli/UserCli/UserDeleteCli/createPolarSubscriptionRevoker/createPolarSubscriptionRevoker";
import { createUserDeleteDependencies } from "@ava-cli/UserCli/UserDeleteCli/createUserDeleteDependencies/createUserDeleteDependencies";
import { runUserDelete } from "@ava-cli/UserCli/UserDeleteCli/runUserDelete/runUserDelete";
import { CliTheme } from "@ava-cli/utils/CliTheme/CliTheme";
import { TerminalMenu } from "@ava-cli/utils/TerminalMenu/TerminalMenu";
import { Acclimate } from "@avandar/acclimate";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "$/types/database.types";
import type { UserDeleteTarget } from "@ava-cli/UserCli/UserDeleteCli/runUserDelete/runUserDelete";
import type { CommandHelpSpec } from "@ava-cli/utils/CommandHelp/CommandHelp";

const COMMAND_NAME = "ava user delete";

const CONFIRM_QUESTION =
  "Delete this user and everything above? This cannot be undone.";

type UserDeleteFlags = Readonly<{
  email?: string;
  id?: string;
  dryRun?: boolean;
  yes?: boolean;
}>;

/**
 * Who to delete, from `--email` or `--id`. Exactly one is required.
 *
 * @throws When both or neither are passed, or the value is malformed.
 */
export function parseUserDeleteTarget(
  options: Readonly<{ email?: string; id?: string }>,
): UserDeleteTarget {
  const { email, id } = options;
  if (email !== undefined && id === undefined) {
    if (!z.email().safeParse(email).success) {
      throw new Error(`"${email}" is not an email address.`);
    }
    return { kind: "email", email };
  }
  if (id !== undefined && email === undefined) {
    if (!z.uuid().safeParse(id).success) {
      throw new Error(`"${id}" is not a user id. A user id is a UUID.`);
    }
    return { kind: "id", id };
  }
  throw new Error("Pass exactly one of --email and --id.");
}

/** Whether the loaded env file can revoke Polar subscriptions. */
function _hasPolarCredentials(): boolean {
  const accessToken = process.env.POLAR_ACCESS_TOKEN?.trim() ?? "";
  const serverType = process.env.POLAR_SERVER_TYPE?.trim();
  return (
    accessToken !== "" &&
    (serverType === "sandbox" || serverType === "production")
  );
}

function _writeLines(lines: readonly string[]): void {
  lines.forEach((text) => {
    CliTheme.writeLine({ stream: process.stdout, text });
  });
}

async function _run(flags: UserDeleteFlags): Promise<void> {
  const target = parseUserDeleteTarget(flags);
  const apiUrl = AvaEnv.requireVar("VITE_SUPABASE_API_URL").replace(/\/+$/, "");
  const supabaseAdminClient = createClient<Database>(
    apiUrl,
    AvaEnv.requireVar("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  process.exitCode = await runUserDelete({
    target,
    isDryRun: flags.dryRun === true,
    isYes: flags.yes === true,
    dependencies: createUserDeleteDependencies({
      supabaseAdminClient,
      revokePolarSubscription: createPolarSubscriptionRevoker({
        getSubscriptionsApi: () => {
          return createPolarSdkFromEnv().subscriptions;
        },
      }),
      hasPolarCredentials: _hasPolarCredentials,
      isInteractive: TerminalMenu.isAvailable,
      confirm: () => {
        return TerminalMenu.confirm({
          question: CONFIRM_QUESTION,
          isYesDefault: false,
        });
      },
      writeLines: _writeLines,
      envName: AvaEnv.getLoadedEnvName(),
      apiUrl,
    }),
  });
}

/** Deletes one user and everything that belongs to them. */
export const UserDeleteCli = Acclimate.createCli("delete")
  .description(
    "Delete one user and everything that belongs to them, or explain what " +
      "blocks it. Targets the local stack unless --env names another.",
  )
  .addOption({
    name: "--email",
    description: "Email of the user to delete.",
    required: false,
    type: "string",
  })
  .addOption({
    name: "--id",
    description: "Auth user id of the user to delete.",
    required: false,
    type: "string",
  })
  .addOption({
    name: "--dry-run",
    description:
      "Print what would be deleted and what blocks. Deletes nothing.",
    required: false,
    type: "boolean",
  })
  .addOption({
    name: "--yes",
    aliases: ["-y"] as const,
    description:
      "Delete without the confirmation prompt. Required without a terminal.",
    required: false,
    type: "boolean",
  })
  .action((flags: UserDeleteFlags) => {
    return _run(flags).catch((error: unknown) => {
      CliTheme.error({
        command: COMMAND_NAME,
        message: error instanceof Error ? error.message : String(error),
        hint: "Check the options and the env file, then retry.",
      });
      process.exitCode = 1;
    });
  });

/** What `ava user delete --help` prints. */
export const UserDeleteHelp: CommandHelpSpec = {
  commandPath: ["user", "delete"],
  cli: UserDeleteCli,
  usage: [
    "ava user delete (--email <email> | --id <user-id>) [--dry-run] [--yes] [--env <name>]",
  ],
  labels: { "--email": "<email>", "--id": "<user-id>" },
  examples: [
    {
      label: "ava user delete --email someone@example.com --dry-run",
      description: "See what would be deleted from the local stack.",
    },
    {
      label: "ava user delete --id <user-id> --env production --yes",
      description: "Delete a production user without a prompt.",
    },
  ],
};
