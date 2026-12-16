import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { UserDeletionPlan } from "@ava-cli/UserCli/UserDeleteCli/makeUserDeletionPlanFromFootprint/makeUserDeletionPlanFromFootprint";

/** What a deletion step removes. */
export type UserDeletionStepKind =
  | "deleteWorkspace"
  | "deleteShareGrants"
  | "deleteEmailInvites"
  | "deleteAnalyticsEvents"
  | "deleteAuthUser";

/** One idempotent deletion step, run in order. */
export type UserDeletionStep = Readonly<{
  kind: UserDeletionStepKind;
  label: string;
  run: () => Promise<void>;
}>;

/** How a deletion run ended. */
export type UserDeletionResult =
  | Readonly<{ status: "deleted"; completedStepLabels: readonly string[] }>
  | Readonly<{
      status: "failed";
      completedStepLabels: readonly string[];
      failedStep: Readonly<{ kind: UserDeletionStepKind; label: string }>;
      errorMessage: string;
    }>;

type MakeStepsOptions = Readonly<{
  supabaseAdminClient: AvaSupabaseDBClient;
  plan: UserDeletionPlan;
  revokePolarSubscription: (polarSubscriptionId: string) => Promise<void>;
}>;

/** The message of a thrown Error, or of a thrown `{ message }` object. */
function _getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return String(error);
}

function _buildWorkspaceSteps(options: MakeStepsOptions): UserDeletionStep[] {
  const { supabaseAdminClient, plan, revokePolarSubscription } = options;
  return plan.footprint.ownedWorkspaces.map((workspace) => {
    return {
      kind: "deleteWorkspace",
      label: `Delete workspace "${workspace.name}" (${workspace.id})`,
      run: async () => {
        await WorkspaceDeletion.deleteWorkspace({
          supabaseAdminClient,
          workspaceId: workspace.id,
          revokePolarSubscription,
        });
      },
    };
  });
}

/** The last step. Deleting the auth user cascades to the user's own rows. */
function _buildAuthUserStep(options: MakeStepsOptions): UserDeletionStep {
  const { supabaseAdminClient: client, plan } = options;
  return {
    kind: "deleteAuthUser",
    label: "Delete the auth user",
    run: async () => {
      const { error } = await client.auth.admin.deleteUser(
        plan.footprint.user.id,
      );
      if (error) {
        throw new Error(error.message);
      }
    },
  };
}

function _buildAccountSteps(options: MakeStepsOptions): UserDeletionStep[] {
  const { supabaseAdminClient: client, plan } = options;
  const { user, emailInviteIds } = plan.footprint;
  // Analytics events go before the auth user because their foreign key would
  // otherwise clear the user id and leave the rows behind.
  return [
    {
      kind: "deleteShareGrants",
      label: "Delete the user's share grants",
      run: async () => {
        await client
          .from("resource_shares")
          .delete()
          .eq("principal_type", "user")
          .eq("principal_id", user.id)
          .throwOnError();
      },
    },
    {
      kind: "deleteEmailInvites",
      label: "Delete invites to the user's email",
      run: async () => {
        if (emailInviteIds.length > 0) {
          await client
            .from("workspace_invites")
            .delete()
            .in("id", [...emailInviteIds])
            .throwOnError();
        }
      },
    },
    {
      kind: "deleteAnalyticsEvents",
      label: "Delete the user's analytics events",
      run: async () => {
        await client
          .from("usage_analytics_events")
          .delete()
          .eq("user_id", user.id)
          .throwOnError();
      },
    },
    _buildAuthUserStep(options),
  ];
}

/**
 * Builds and runs the ordered steps that delete a planned user. Used by
 * `createUserDeleteDependencies` to give `runUserDelete` its deletion.
 */
export const UserDeletion = {
  /** The steps for a plan, in the order they must run. */
  makeStepsFromPlan: (options: MakeStepsOptions): UserDeletionStep[] => {
    // Each owned workspace goes through the product's workspace path first.
    // The auth user goes last, and its deletion cascades to the user's own
    // rows.
    return [..._buildWorkspaceSteps(options), ..._buildAccountSteps(options)];
  },

  /** Runs steps in order and stops at the first failure. */
  runSteps: async (
    steps: readonly UserDeletionStep[],
  ): Promise<UserDeletionResult> => {
    const completedStepLabels: string[] = [];
    for (const step of steps) {
      try {
        // Sequential: the auth delete needs every owned workspace gone.
        await step.run();
      } catch (error: unknown) {
        return {
          status: "failed",
          completedStepLabels,
          failedStep: { kind: step.kind, label: step.label },
          errorMessage: _getErrorMessage(error),
        };
      }
      completedStepLabels.push(step.label);
    }
    return { status: "deleted", completedStepLabels };
  },
};
