import { makeUserDeletionPlanFromFootprint } from "@ava-cli/UserCli/UserDeleteCli/makeUserDeletionPlanFromFootprint/makeUserDeletionPlanFromFootprint";
import { UserDeletionText } from "@ava-cli/UserCli/UserDeleteCli/UserDeletionText/UserDeletionText";
import type { UserDeletionPlan } from "@ava-cli/UserCli/UserDeleteCli/makeUserDeletionPlanFromFootprint/makeUserDeletionPlanFromFootprint";
import type { UserDeletionResult } from "@ava-cli/UserCli/UserDeleteCli/UserDeletion/UserDeletion";
import type { UserFootprint } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

/** Who to delete, from `--email` or `--id`. */
export type UserDeleteTarget =
  | Readonly<{ kind: "email"; email: string }>
  | Readonly<{ kind: "id"; id: string }>;

/** Everything `runUserDelete` reads, changes, or asks through. */
export type RunUserDeleteDependencies = Readonly<{
  getUserIdFromTarget: (
    target: UserDeleteTarget,
  ) => Promise<string | undefined>;
  readFootprint: (userId: string) => Promise<UserFootprint>;
  hasPolarCredentials: () => boolean;
  runDeletion: (plan: UserDeletionPlan) => Promise<UserDeletionResult>;
  isInteractive: () => boolean;
  confirm: () => Promise<boolean>;
  writeLines: (lines: readonly string[]) => void;
  envName: string;
  apiUrl: string;
}>;

type Confirmation = "confirmed" | "declined" | "noTerminal";

async function _getConfirmation(
  options: Readonly<{
    isYes: boolean;
    dependencies: RunUserDeleteDependencies;
  }>,
): Promise<Confirmation> {
  if (options.isYes) {
    return "confirmed";
  }
  if (!options.dependencies.isInteractive()) {
    return "noTerminal";
  }
  return (await options.dependencies.confirm()) ? "confirmed" : "declined";
}

/**
 * Deletes one user, or explains why it will not, and returns the exit code.
 *
 * Reads everything first and changes nothing when a blocker exists, on a dry
 * run, or when the prompt is declined. A dry run with a blocker exits 1, so a
 * script can check a list of users before deleting any.
 */
export async function runUserDelete(
  options: Readonly<{
    target: UserDeleteTarget;
    isDryRun: boolean;
    isYes: boolean;
    dependencies: RunUserDeleteDependencies;
  }>,
): Promise<number> {
  const { target, isDryRun, isYes, dependencies } = options;
  const { envName, apiUrl, writeLines } = dependencies;
  writeLines(
    UserDeletionText.makeTargetLinesFromEnvironment({ envName, apiUrl }),
  );
  const userId = await dependencies.getUserIdFromTarget(target);
  if (userId === undefined) {
    writeLines([UserDeletionText.makeNotFoundLineFromTarget(target)]);
    return 1;
  }
  const plan = makeUserDeletionPlanFromFootprint({
    footprint: await dependencies.readFootprint(userId),
    hasPolarCredentials: dependencies.hasPolarCredentials(),
  });
  writeLines(UserDeletionText.makeLinesFromPlan({ plan, envName }));
  if (plan.blockers.length > 0 || isDryRun) {
    return plan.blockers.length > 0 ? 1 : 0;
  }
  const confirmation = await _getConfirmation({ isYes, dependencies });
  if (confirmation === "noTerminal") {
    writeLines(["Pass --yes to delete without a prompt."]);
    return 1;
  }
  if (confirmation === "declined") {
    writeLines(["Nothing was deleted."]);
    return 0;
  }
  const result = await dependencies.runDeletion(plan);
  writeLines(UserDeletionText.makeLinesFromResult(result));
  return result.status === "deleted" ? 0 : 1;
}
