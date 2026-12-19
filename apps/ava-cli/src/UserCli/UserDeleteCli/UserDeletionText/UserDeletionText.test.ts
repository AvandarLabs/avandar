import {
  createOwnedWorkspaceFixture,
  createUserFootprintFixture,
  ZERO_CASCADED_ROW_COUNTS,
  ZERO_CLEARED_ROW_COUNTS,
  ZERO_RESOURCE_COUNTS,
} from "@ava-cli/UserCli/UserDeleteCli/__tests__/UserFootprint.fixtures";
import { makeUserDeletionPlanFromFootprint } from "@ava-cli/UserCli/UserDeleteCli/makeUserDeletionPlanFromFootprint/makeUserDeletionPlanFromFootprint";
import { UserDeletionText } from "@ava-cli/UserCli/UserDeleteCli/UserDeletionText/UserDeletionText";
import { describe, expect, it } from "vitest";
import type { UserFootprint } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

function _planText({
  footprint,
  hasPolarCredentials = true,
}: Readonly<{
  footprint: UserFootprint;
  hasPolarCredentials?: boolean;
}>) {
  return UserDeletionText.makeLinesFromPlan({
    plan: makeUserDeletionPlanFromFootprint({
      footprint,
      hasPolarCredentials,
    }),
    envName: "production",
  }).join("\n");
}

describe("UserDeletionText", () => {
  it("lists an owned workspace with its counts, files, and subscription", () => {
    const text = _planText({
      footprint: createUserFootprintFixture({
        ownedWorkspaces: [
          createOwnedWorkspaceFixture({
            name: "Acme",
            resourceCounts: { ...ZERO_RESOURCE_COUNTS, dataset: 3 },
            storedFileCount: 12,
            subscription: { polarSubscriptionId: "polar-1" },
          }),
        ],
      }),
    });
    expect(text).toContain(
      'Workspace "Acme" (workspace-own): datasets 3, dashboards 0, maps 0, ' +
        "concepts 0, data dictionaries 0, crosswalks 0, other members 0, " +
        "stored files 12, " +
        "subscription billed through Polar",
    );
  });

  it("prints the production warning only for the production env", () => {
    expect(
      UserDeletionText.makeTargetLinesFromEnvironment({
        envName: "production",
        apiUrl: "https://example.supabase.co",
      }),
    ).toContain("WARNING: this deletes data from the PRODUCTION database.");
    expect(
      UserDeletionText.makeTargetLinesFromEnvironment({
        envName: "development",
        apiUrl: "http://127.0.0.1:54321",
      }),
    ).toEqual(["Target: development (http://127.0.0.1:54321)"]);
  });

  it("lists rows kept with the user cleared only when there are some", () => {
    expect(
      _planText({ footprint: createUserFootprintFixture() }),
    ).not.toContain("Kept with the user cleared");
    const text = _planText({
      footprint: createUserFootprintFixture({
        clearedRowCounts: { ...ZERO_CLEARED_ROW_COUNTS, comment: 3 },
      }),
    });
    expect(text).toContain("Kept with the user cleared:\n  Comments: 3");
  });

  it("lists rows the auth delete removes elsewhere only when there are some", () => {
    const text = _planText({
      footprint: createUserFootprintFixture({
        analyticsEventCount: 4,
        cascadedRowCounts: {
          ...ZERO_CASCADED_ROW_COUNTS,
          commentReaction: 2,
          userGroupMembership: 1,
        },
      }),
    });
    expect(text).toContain(
      "  Analytics events: 4\n" +
        "  Comment reactions: 2\n" +
        "  User group memberships: 1\n" +
        "  The account, its profiles, and its personal settings",
    );
  });

  it("states the fix for an owned workspace with other members", () => {
    const text = _planText({
      footprint: createUserFootprintFixture({
        ownedWorkspaces: [
          createOwnedWorkspaceFixture({ name: "Acme", otherMemberCount: 2 }),
        ],
      }),
    });
    expect(text).toContain(
      'Workspace "Acme" (workspace-own) has 2 other members. Remove them or ' +
        "transfer the workspace in the product, then rerun.",
    );
  });

  it("names the env file in the missing Polar credentials blocker", () => {
    const text = _planText({
      footprint: createUserFootprintFixture({
        ownedWorkspaces: [
          createOwnedWorkspaceFixture({
            subscription: { polarSubscriptionId: "polar-1" },
          }),
        ],
      }),
      hasPolarCredentials: false,
    });
    expect(text).toContain(".env.production lacks POLAR_ACCESS_TOKEN");
  });

  it("reports the failed step and how to rerun when the auth delete fails", () => {
    const text = UserDeletionText.makeLinesFromResult({
      status: "failed",
      completedStepLabels: ["Delete the user's analytics events"],
      failedStep: { kind: "deleteAuthUser", label: "Delete the auth user" },
      errorMessage: "Database error deleting user",
    }).join("\n");
    expect(text).toContain('Stopped at "Delete the auth user"');
    expect(text).not.toContain("Storage");
    expect(text).toContain("Rerun the same command to finish.");
  });
});
