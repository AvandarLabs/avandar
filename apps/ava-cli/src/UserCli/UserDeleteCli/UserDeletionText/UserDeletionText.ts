import {
  CASCADED_ROW_KINDS,
  CLEARED_ROW_KINDS,
  OWNED_RESOURCE_KINDS,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.constants";
import { propEq } from "@avandar/utils";
import { match } from "ts-pattern";
import type {
  UserDeletionBlocker,
  UserDeletionPlan,
} from "@ava-cli/UserCli/UserDeleteCli/makeUserDeletionPlanFromFootprint/makeUserDeletionPlanFromFootprint";
import type { UserDeleteTarget } from "@ava-cli/UserCli/UserDeleteCli/runUserDelete/runUserDelete";
import type { UserDeletionResult } from "@ava-cli/UserCli/UserDeleteCli/UserDeletion/UserDeletion";
import type {
  CascadedRowKind,
  ClearedRowKind,
  OwnedResourceKind,
  OwnedWorkspaceFootprint,
  UserFootprint,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

const RESOURCE_NOUNS: Readonly<
  Record<OwnedResourceKind, Readonly<{ one: string; many: string }>>
> = {
  dataset: { one: "dataset", many: "datasets" },
  dashboard: { one: "dashboard", many: "dashboards" },
  map: { one: "map", many: "maps" },
  concept: { one: "concept", many: "concepts" },
  dataDictionary: { one: "data dictionary", many: "data dictionaries" },
  crosswalk: { one: "crosswalk", many: "crosswalks" },
};

const CLEARED_ROW_LABELS: Readonly<Record<ClearedRowKind, string>> = {
  comment: "Comments",
  commentRevision: "Comment revisions",
  activityEvent: "Activity events",
  connection: "Database connections",
  pluginInstallation: "Plugin installations",
  pluginContentImport: "Plugin content imports",
  pluginDataSlotBinding: "Plugin data slot bindings",
};

const CASCADED_ROW_LABELS: Readonly<Record<CascadedRowKind, string>> = {
  commentReaction: "Comment reactions",
  commentMention: "Mentions of the user in comments",
  sentInvite: "Invites the user sent",
  userGroupMembership: "User group memberships",
};

function _countNoun(
  numItems: number,
  noun: Readonly<{ one: string; many: string }>,
): string {
  return `${numItems} ${numItems === 1 ? noun.one : noun.many}`;
}

function _workspaceLabel(footprint: UserFootprint, workspaceId: string) {
  const ownedName = footprint.ownedWorkspaces.find(
    propEq("id", workspaceId),
  )?.name;
  const name = ownedName ?? footprint.workspaceNamesById[workspaceId] ?? "?";
  return `Workspace "${name}" (${workspaceId})`;
}

function _subscriptionText(workspace: OwnedWorkspaceFootprint): string {
  if (workspace.subscription === undefined) {
    return "no subscription";
  }
  return workspace.subscription.polarSubscriptionId === undefined
    ? "native free subscription"
    : "subscription billed through Polar";
}

function _ownedWorkspaceLine(workspace: OwnedWorkspaceFootprint): string {
  const resourceCountPhrases = OWNED_RESOURCE_KINDS.map((kind) => {
    return `${RESOURCE_NOUNS[kind].many} ${workspace.resourceCounts[kind]}`;
  });
  return (
    `  Workspace "${workspace.name}" (${workspace.id}): ${resourceCountPhrases.join(", ")}, ` +
    `other members ${workspace.otherMemberCount}, ` +
    `stored files ${workspace.storedFileCount}, ${_subscriptionText(workspace)}`
  );
}

function _userLines(footprint: UserFootprint): string[] {
  const { user } = footprint;
  return [
    `User: ${user.email ?? "(no email)"} (${user.id})`,
    `  Created ${user.createdAt.slice(0, 10)}, last signed in ` +
      `${user.lastSignInAt?.slice(0, 10) ?? "never"}`,
  ];
}

function _willDeleteLines(footprint: UserFootprint): string[] {
  // Rows the auth delete's cascade removes are listed only when there are
  // some, since most users have none.
  const cascadedLines = CASCADED_ROW_KINDS.filter((kind) => {
    return footprint.cascadedRowCounts[kind] > 0;
  }).map((kind) => {
    return `  ${CASCADED_ROW_LABELS[kind]}: ${footprint.cascadedRowCounts[kind]}`;
  });
  return [
    "Will delete:",
    ...footprint.ownedWorkspaces.map(_ownedWorkspaceLine),
    `  Memberships in other workspaces: ${footprint.otherMembershipCount}`,
    `  Share grants: ${footprint.shareGrantCount}`,
    `  Invites to this email: ${footprint.emailInviteIds.length}`,
    `  Analytics events: ${footprint.analyticsEventCount}`,
    ...cascadedLines,
    "  The account, its profiles, and its personal settings",
  ];
}

function _clearedLines(footprint: UserFootprint): string[] {
  const lines = CLEARED_ROW_KINDS.filter((kind) => {
    return footprint.clearedRowCounts[kind] > 0;
  }).map((kind) => {
    return `  ${CLEARED_ROW_LABELS[kind]}: ${footprint.clearedRowCounts[kind]}`;
  });
  return lines.length === 0 ? [] : ["Kept with the user cleared:", ...lines];
}

function _blockerText(
  options: Readonly<{
    blocker: UserDeletionBlocker;
    footprint: UserFootprint;
    envName: string;
  }>,
): string {
  const { blocker, footprint, envName } = options;
  const workspace = _workspaceLabel(footprint, blocker.workspaceId);
  return match(blocker)
    .with({ kind: "sharedOwnedWorkspace" }, ({ otherMemberCount }) => {
      return `${workspace} has ${_countNoun(otherMemberCount, { one: "other member", many: "other members" })}. Remove them or transfer the workspace in the product, then rerun.`;
    })
    .with(
      { kind: "resourcesInOtherWorkspace" },
      ({ numResources, resourceKind }) => {
        return `The user owns ${_countNoun(numResources, RESOURCE_NOUNS[resourceKind])} in ${workspace}. Transfer them to another member in that workspace's settings, then rerun.`;
      },
    )
    .with({ kind: "assignedCasesInOtherWorkspace" }, ({ numCases }) => {
      return `The user is assigned ${_countNoun(numCases, { one: "case", many: "cases" })} in ${workspace}. Reassign them, then rerun.`;
    })
    .with({ kind: "billingOwnerOfOtherWorkspace" }, () => {
      return `The user is the billing owner of the subscription on ${workspace}. Resolve the subscription's owner, then rerun.`;
    })
    .with({ kind: "googleSheetsInOtherWorkspace" }, ({ numSheets }) => {
      return `${_countNoun(numSheets, { one: "Google Sheets dataset", many: "Google Sheets datasets" })} in ${workspace} read through the user's Google connection. Reconnect or remove them, then rerun.`;
    })
    .with({ kind: "missingPolarCredentials" }, () => {
      return `${workspace} has a subscription billed through Polar, and .env.${envName} lacks POLAR_ACCESS_TOKEN or POLAR_SERVER_TYPE. Add them, then rerun.`;
    })
    .exhaustive();
}

/** Lines `ava user delete` prints. Plain text: the caller adds color. */
export const UserDeletionText = {
  /** Which database the command reads and changes. */
  makeTargetLinesFromEnvironment: (
    options: Readonly<{ envName: string; apiUrl: string }>,
  ): string[] => {
    return [
      `Target: ${options.envName} (${options.apiUrl})`,
      ...(options.envName === "production"
        ? ["WARNING: this deletes data from the PRODUCTION database."]
        : []),
    ];
  },

  /** The line for an email or id that matches no user. */
  makeNotFoundLineFromTarget: (target: UserDeleteTarget): string => {
    return target.kind === "email"
      ? `No user with email "${target.email}".`
      : `No user with id "${target.id}".`;
  },

  /** The user, what will be deleted or kept, and every blocker. */
  makeLinesFromPlan: (
    options: Readonly<{ plan: UserDeletionPlan; envName: string }>,
  ): string[] => {
    const { plan, envName } = options;
    const { footprint } = plan;
    const blockerLines = plan.blockers.map((blocker) => {
      return `  ${_blockerText({ blocker, footprint, envName })}`;
    });
    return [
      ..._userLines(footprint),
      ..._willDeleteLines(footprint),
      ..._clearedLines(footprint),
      ...(blockerLines.length === 0 ? [] : ["Blocked:", ...blockerLines]),
    ];
  },

  /** What a deletion run did, and what to do after a failure. */
  makeLinesFromResult: (result: UserDeletionResult): string[] => {
    const doneLines = result.completedStepLabels.map((label) => {
      return `  Done: ${label}`;
    });
    if (result.status === "deleted") {
      return ["Deleted the user.", ...doneLines];
    }
    return [
      `Stopped at "${result.failedStep.label}": ${result.errorMessage}`,
      ...(result.failedStep.kind === "deleteAuthUser"
        ? [
            "Supabase refuses to delete a user who still owns Storage " +
              "objects, such as a file they uploaded into someone else's " +
              "workspace. Remove those files, then rerun.",
          ]
        : []),
      ...doneLines,
      "Rerun the same command to finish.",
    ];
  },
};
