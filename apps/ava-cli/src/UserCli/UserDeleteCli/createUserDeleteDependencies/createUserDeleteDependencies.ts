import { UserDeletion } from "@ava-cli/UserCli/UserDeleteCli/UserDeletion/UserDeletion";
import { UserFootprintReader } from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/UserFootprintReader";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { RunUserDeleteDependencies } from "@ava-cli/UserCli/UserDeleteCli/runUserDelete/runUserDelete";

/**
 * Wires the footprint reader and the deletion steps to one Supabase client,
 * alongside the caller's prompt and output. The CLI passes real ones, and the
 * integration suite passes fakes for Polar and the terminal.
 */
export function createUserDeleteDependencies(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    revokePolarSubscription: (polarSubscriptionId: string) => Promise<void>;
  }> &
    Pick<
      RunUserDeleteDependencies,
      | "hasPolarCredentials"
      | "isInteractive"
      | "confirm"
      | "writeLines"
      | "envName"
      | "apiUrl"
    >,
): RunUserDeleteDependencies {
  const { supabaseAdminClient, revokePolarSubscription, ...interaction } =
    options;
  return {
    ...interaction,
    getUserIdFromTarget: (target) => {
      return UserFootprintReader.getUserIdFromTarget({
        supabaseAdminClient,
        target,
      });
    },
    readFootprint: (userId) => {
      return UserFootprintReader.read({ supabaseAdminClient, userId });
    },
    runDeletion: (plan) => {
      return UserDeletion.runSteps(
        UserDeletion.makeStepsFromPlan({
          supabaseAdminClient,
          plan,
          revokePolarSubscription,
        }),
      );
    },
  };
}
