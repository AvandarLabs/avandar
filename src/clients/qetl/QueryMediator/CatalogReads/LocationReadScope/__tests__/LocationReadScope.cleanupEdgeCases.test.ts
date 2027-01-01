/**
 * Regression tests for back-to-back revocation cleanup finalization and
 * public-snapshot reload isolation against `LocationReadScope`.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  markLocationLookupTracked,
  resetTrackedLocationLookupsForTest,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const USER_A = "11111111-1111-4111-8111-111111111111" as User.Id;
const USER_B = "22222222-2222-4222-8222-222222222222" as User.Id;
const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333" as Workspace.Id;
const DATASET_A = "44444444-4444-4444-8444-444444444444" as Dataset.Id;
const DASHBOARD_ID = "66666666-6666-4666-8666-666666666666" as Dashboard.Id;
const PUBLIC_OWNER = {
  bucket: "published" as const,
  dashboardId: DASHBOARD_ID,
  snapshotRevision: "77777777-7777-4777-8777-777777777777",
};

function _createDeferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

let dropTableViewAndFileMock: ReturnType<typeof vi.fn>;
let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  dropTableViewAndFileMock = vi.fn(
    async ({ tableOrViewName }: { tableOrViewName: string }) => {
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(tableOrViewName);
      resetTrackedLocationLookupsForTest();
    },
  );
  LocationReadScope.resetForTest();
  QueryableRelationColumns.clear();
  resetTrackedLocationLookupsForTest();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_A);
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
  });
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  LocationReadScope.resetForTest();
  QueryableRelationColumns.clear();
  resetTrackedLocationLookupsForTest();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_A);
  queryClient.clear();
});

describe("LocationReadScope back-to-back cleanups and public snapshot isolation", () => {
  it("clears reloadRequired and invalid markers after back-to-back revoke and sign-out cleanups succeed", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketA = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    markLocationLookupTracked(DATASET_A);
    LocationReadScope.trackJoinedDataset({
      datasetId: DATASET_A,
      ticket: ticketA,
    });

    const leaseEntered = _createDeferred();
    const releaseActiveLease = _createDeferred();
    const activeWork =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_A],
        operation: async () => {
          leaseEntered.resolve();
          await releaseActiveLease.promise;
        },
      });
    await leaseEntered.promise;

    try {
      LocationReadScope.revoke(DATASET_A);
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    } finally {
      releaseActiveLease.resolve();
    }
    await activeWork;
    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).toHaveBeenCalledTimes(1);
    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(false);
    expect(
      DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(DATASET_A),
    ).toBe(false);
  });

  it("clears reloadRequired and invalid markers after authorizeDatasetRead relation denial triggers duplicate revocations", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketA = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    markLocationLookupTracked(DATASET_A);
    LocationReadScope.trackJoinedDataset({
      datasetId: DATASET_A,
      ticket: ticketA,
    });

    // Mirrors real `assertWorkspaceRelations` revoking before throwing, while
    // `authorizeLocationDatasetRead` also catches and revokes on denial.
    await expect(
      LocationReadScope.authorizeDatasetRead({
        workspaceId: WORKSPACE_ID,
        datasetId: DATASET_A,
        verifiedUserId: USER_A,
        waitForPlatformFn: async () => {
          return "web";
        },
        assertRelationsFn: async () => {
          LocationReadScope.revoke(DATASET_A);
          throw new WorkspaceRelationsDeniedError({
            workspaceId: WORKSPACE_ID,
            deniedDatasetIds: [DATASET_A],
          });
        },
      }),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);

    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).toHaveBeenCalledTimes(1);
    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(false);
    expect(
      DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(DATASET_A),
    ).toBe(false);
  });

  it("clears workspace reloadRequired when public snapshot ownership is established after an ordinary workspace sign-out", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    QueryableRelationColumns.remember({
      datasetId: DATASET_A,
      columns: "all",
      staleAt: undefined,
      projectionKey: "workspace-ordinary",
    });

    // Ordinary (non-joined) workspace dataset gets marked reloadRequired on
    // sign-out without any queued physical drop.
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(true);

    // Public snapshot subsequently loads and takes ownership of the bare table.
    DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
      datasetId: DATASET_A,
      owner: PUBLIC_OWNER,
    });

    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(false);
    expect(
      DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(DATASET_A),
    ).toBe(false);
  });

  it("clears reloadRequired and leaves public snapshot intact when revocation fires mid-public-load", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketA = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    markLocationLookupTracked(DATASET_A);
    LocationReadScope.trackJoinedDataset({
      datasetId: DATASET_A,
      ticket: ticketA,
    });

    const clearedOwnerMidLoad = _createDeferred();
    const finishPublicLoad = _createDeferred();
    const publicLoad =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_A],
        operation: async () => {
          // Mirrors `LocalPublicDatasetRawDataClient._loadDatasetToMemory`:
          // clears ownership before loading parquet, then sets public owner.
          DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_A);
          clearedOwnerMidLoad.resolve();
          await finishPublicLoad.promise;
          DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
            datasetId: DATASET_A,
            owner: PUBLIC_OWNER,
          });
        },
      });
    await clearedOwnerMidLoad.promise;

    try {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    } finally {
      finishPublicLoad.resolve();
    }
    await publicLoad;
    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(false);
    expect(
      DatasetDuckDbCoordinator.isPublicSnapshotDatasetOwner({
        datasetId: DATASET_A,
        owner: PUBLIC_OWNER,
      }),
    ).toBe(true);
  });

  it("rejects multi-hop generation jumps in verifyWorkspaceSessionEntry while allowing single-hop owner sync", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const generationBefore = LocationReadScope.getSessionGeneration();
    const signOutSequenceBefore = LocationReadScope.getSignOutSequence();
    const workspaceEpochBefore =
      LocationReadScope.getWorkspaceEpoch(WORKSPACE_ID);

    // Multi-hop: gen 2 -> sync(B) 3 -> SIGNED_IN(A) 4 -> sync(B) 5.
    LocationReadScope.syncAuthenticatedUser(USER_B);
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    LocationReadScope.syncAuthenticatedUser(USER_B);

    expect(() => {
      LocationReadScope.verifyWorkspaceSessionEntry({
        workspaceId: WORKSPACE_ID,
        userId: USER_B,
        generationBefore,
        signOutSequenceBefore,
        workspaceEpochBefore,
      });
    }).toThrow(LocationReadScopeError);

    // Genuine single-hop owner sync (gen 5 -> gen 6) is still adopted.
    const singleHopBefore = LocationReadScope.getSessionGeneration();
    LocationReadScope.syncAuthenticatedUser(USER_A);
    expect(
      LocationReadScope.verifyWorkspaceSessionEntry({
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        generationBefore: singleHopBefore,
        signOutSequenceBefore,
        workspaceEpochBefore,
      }),
    ).toEqual({
      sessionGeneration: singleHopBefore + 1,
      workspaceEpoch: workspaceEpochBefore,
    });
  });

  it("rejects multi-hop generation jumps across authorizeDatasetRead membership verification", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const assertRelationsFn = vi.fn(async () => {
      return [DATASET_A];
    });

    await expect(
      LocationReadScope.authorizeDatasetRead({
        workspaceId: WORKSPACE_ID,
        datasetId: DATASET_A,
        waitForPlatformFn: async () => {
          return "web";
        },
        assertMembershipFn: async () => {
          // Multi-hop: a new same-user SIGNED_IN advances generation before a
          // concurrent syncAuthenticatedUser(B) advances it again.
          LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
          LocationReadScope.syncAuthenticatedUser(USER_B);
          return USER_B;
        },
        assertRelationsFn,
      }),
    ).rejects.toMatchObject({
      name: "LocationReadScopeError",
      code: "session-generation-mismatch",
    });

    expect(assertRelationsFn).not.toHaveBeenCalled();
  });
});
