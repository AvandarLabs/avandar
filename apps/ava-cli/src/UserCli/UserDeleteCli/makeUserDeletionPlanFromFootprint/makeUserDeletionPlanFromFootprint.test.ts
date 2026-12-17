import {
  createOwnedWorkspaceFixture,
  createUserFootprintFixture,
  NO_RESOURCES_IN_OTHER_WORKSPACES,
} from "@ava-cli/UserCli/UserDeleteCli/__tests__/UserFootprint.fixtures";
import { makeUserDeletionPlanFromFootprint } from "@ava-cli/UserCli/UserDeleteCli/makeUserDeletionPlanFromFootprint/makeUserDeletionPlanFromFootprint";
import { describe, expect, it } from "vitest";
import type { UserFootprint } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

function _getBlockers({
  footprint,
  hasPolarCredentials = true,
}: Readonly<{
  footprint: UserFootprint;
  hasPolarCredentials?: boolean;
}>) {
  return makeUserDeletionPlanFromFootprint({ footprint, hasPolarCredentials })
    .blockers;
}

describe("makeUserDeletionPlanFromFootprint", () => {
  it("has no blockers for a user with no workspace", () => {
    expect(_getBlockers({ footprint: createUserFootprintFixture() })).toEqual(
      [],
    );
  });

  it("has no blockers for the only member of their own workspace", () => {
    const footprint = createUserFootprintFixture({
      ownedWorkspaces: [createOwnedWorkspaceFixture({ storedFileCount: 4 })],
    });
    expect(_getBlockers({ footprint })).toEqual([]);
  });

  it("blocks on an owned workspace that has other members", () => {
    const footprint = createUserFootprintFixture({
      ownedWorkspaces: [createOwnedWorkspaceFixture({ otherMemberCount: 2 })],
    });
    expect(_getBlockers({ footprint })).toEqual([
      {
        kind: "sharedOwnedWorkspace",
        workspaceId: "workspace-own",
        otherMemberCount: 2,
      },
    ]);
  });

  it("blocks on datasets the user owns in someone else's workspace", () => {
    const footprint = createUserFootprintFixture({
      resourcesInOtherWorkspaces: {
        ...NO_RESOURCES_IN_OTHER_WORKSPACES,
        dataset: [{ workspaceId: "workspace-other", numRows: 3 }],
      },
    });
    expect(_getBlockers({ footprint })).toEqual([
      {
        kind: "resourcesInOtherWorkspace",
        workspaceId: "workspace-other",
        resourceKind: "dataset",
        numResources: 3,
      },
    ]);
  });

  it("blocks on cases assigned to the user in someone else's workspace", () => {
    const footprint = createUserFootprintFixture({
      assignedCasesInOtherWorkspaces: [
        { workspaceId: "workspace-other", numRows: 2 },
      ],
    });
    expect(_getBlockers({ footprint })).toEqual([
      {
        kind: "assignedCasesInOtherWorkspace",
        workspaceId: "workspace-other",
        numCases: 2,
      },
    ]);
  });

  it("blocks on billing ownership of someone else's subscription", () => {
    const footprint = createUserFootprintFixture({
      billingOwnerOfOtherWorkspaceIds: ["workspace-other"],
    });
    expect(_getBlockers({ footprint })).toEqual([
      { kind: "billingOwnerOfOtherWorkspace", workspaceId: "workspace-other" },
    ]);
  });

  it("blocks on a Google Sheets dataset elsewhere that reads through the user's connection", () => {
    const footprint = createUserFootprintFixture({
      googleSheetsInOtherWorkspaces: [
        { workspaceId: "workspace-other", numRows: 1 },
      ],
    });
    expect(_getBlockers({ footprint })).toEqual([
      {
        kind: "googleSheetsInOtherWorkspace",
        workspaceId: "workspace-other",
        numSheets: 1,
      },
    ]);
  });

  it("blocks on a Polar-billed subscription when Polar credentials are missing", () => {
    const footprint = createUserFootprintFixture({
      ownedWorkspaces: [
        createOwnedWorkspaceFixture({
          subscription: { polarSubscriptionId: "polar-1" },
        }),
      ],
    });
    expect(_getBlockers({ footprint, hasPolarCredentials: false })).toEqual([
      { kind: "missingPolarCredentials", workspaceId: "workspace-own" },
    ]);
  });

  it("does not block on a Polar-billed subscription when Polar credentials are present", () => {
    const footprint = createUserFootprintFixture({
      ownedWorkspaces: [
        createOwnedWorkspaceFixture({
          subscription: { polarSubscriptionId: "polar-1" },
        }),
      ],
    });
    expect(_getBlockers({ footprint, hasPolarCredentials: true })).toEqual([]);
  });

  it("does not block on a native free subscription when Polar credentials are missing", () => {
    const footprint = createUserFootprintFixture({
      ownedWorkspaces: [
        createOwnedWorkspaceFixture({
          subscription: { polarSubscriptionId: undefined },
        }),
      ],
    });
    expect(_getBlockers({ footprint, hasPolarCredentials: false })).toEqual([]);
  });
});
