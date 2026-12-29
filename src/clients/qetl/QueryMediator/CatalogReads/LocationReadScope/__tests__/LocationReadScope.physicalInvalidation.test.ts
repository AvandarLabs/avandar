/**
 * Tests physical DuckDB invalidation, forced-reload marking, lease-first
 * generation guards, deferred drop failures, and public-snapshot isolation
 * when `LocationReadScope` revokes joined datasets.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  hasTrackedLocationLookup,
  markLocationLookupTracked,
  resetTrackedLocationLookupsForTest,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const USER_A = "11111111-1111-4111-8111-111111111111" as User.Id;
const USER_B = "22222222-2222-4222-8222-222222222222" as User.Id;
const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333" as Workspace.Id;
const DATASET_A = "44444444-4444-4444-8444-444444444444" as Dataset.Id;
const DASHBOARD_ID = "66666666-6666-4666-8666-666666666666" as Dashboard.Id;
const EMPTY_PROJECTION_KEY = getProjectionKey([]);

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
  dropTableViewAndFileMock = vi.fn(async ({ tableOrViewName }: { tableOrViewName: string }) => {
    DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(tableOrViewName);
    resetTrackedLocationLookupsForTest();
  });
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

describe("LocationReadScope physical invalidation", () => {
  it("invalidates projection and marks coordinator invalid immediately, waits for active lease, then drops without deadlock", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketA = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    QueryableRelationColumns.remember({
      datasetId: DATASET_A,
      columns: "all",
      staleAt: undefined,
      projectionKey: EMPTY_PROJECTION_KEY,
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

    // Revoke while the active query holds the lease (and with zero observers).
    try {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);

      // Immediately: forced-reload rejects even an empty projection key (unlike
      // `forget` alone) and coordinator blocks workspace DuckDB reads.
      expect(
        QueryableRelationColumns.isProjectionCurrent({
          datasetId: DATASET_A,
          projectionKey: EMPTY_PROJECTION_KEY,
        }),
      ).toBe(false);
      expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(true);
      expect(() => {
        DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_A]);
      }).toThrow(/invalid/i);
      expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    } finally {
      releaseActiveLease.resolve();
    }
    await activeWork;
    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).toHaveBeenCalledTimes(1);
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith(
      expect.objectContaining({
        tableOrViewName: DATASET_A,
        datasetDuckDbLease: expect.any(Object),
      }),
    );
    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(false);
    expect(() => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_A]);
    }).not.toThrow();
  });

  it("guards queued cleanup inside the lease so an obsolete generation never drops a dataset reloaded under a newer generation", async () => {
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
          // User B signs in and reloads DATASET_A before the obsolete cleanup
          // from User A acquires the lease.
          LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
          const ticketB = LocationReadScope.capture({
            userId: USER_B,
            workspaceId: WORKSPACE_ID,
            datasetId: DATASET_A,
          });
          DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(
            DATASET_A,
          );
          QueryableRelationColumns.remember({
            datasetId: DATASET_A,
            columns: "all",
            staleAt: undefined,
            projectionKey: "user-b-projection",
          });
          LocationReadScope.trackJoinedDataset({
            datasetId: DATASET_A,
            ticket: ticketB,
          });
        },
      });
    await leaseEntered.promise;

    // Queue cleanup for User A's obsolete generation while lease is held.
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    releaseActiveLease.resolve();
    await activeWork;
    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(hasTrackedLocationLookup(DATASET_A)).toBe(true);
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_A,
        projectionKey: "user-b-projection",
      }),
    ).toBe(true);
  });

  it("preserves public-snapshot ownership when workspace revocation runs before or during queued cleanup", async () => {
    const publicOwner = {
      bucket: "published" as const,
      dashboardId: DASHBOARD_ID,
      snapshotRevision: "77777777-7777-4777-8777-777777777777",
    };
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
    const releasePublicLoad = _createDeferred();
    const publicLoad =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_A],
        operation: async () => {
          leaseEntered.resolve();
          await releasePublicLoad.promise;
          DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner({
            datasetId: DATASET_A,
            owner: publicOwner,
          });
        },
      });
    await leaseEntered.promise;

    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    releasePublicLoad.resolve();
    await publicLoad;
    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(
      DatasetDuckDbCoordinator.isPublicSnapshotDatasetOwner({
        datasetId: DATASET_A,
        owner: publicOwner,
      }),
    ).toBe(true);
    expect(() => {
      DatasetDuckDbCoordinator.assertPublicSnapshotDatasetOwners({
        datasetIds: [DATASET_A],
        owner: publicOwner,
      });
    }).not.toThrow();

    // A second revocation while the public snapshot already owns the table
    // leaves public ownership intact.
    LocationReadScope.revoke(DATASET_A);
    await LocationReadScope.flushPendingCleanups();
    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(
      DatasetDuckDbCoordinator.isPublicSnapshotDatasetOwner({
        datasetId: DATASET_A,
        owner: publicOwner,
      }),
    ).toBe(true);
  });

  it("keeps coordinator invalid and forced-reload active when physical drop fails until a later safe reload succeeds", async () => {
    const cleanupErrors: unknown[] = [];
    dropTableViewAndFileMock.mockRejectedValueOnce(new Error("drop failed"));
    LocationReadScope.setDependenciesForTest({
      queryClient,
      duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
      onCleanupError: ({ error }) => {
        cleanupErrors.push(error);
      },
    });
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

    LocationReadScope.revoke(DATASET_A);
    await LocationReadScope.flushPendingCleanups();

    expect(cleanupErrors).toHaveLength(1);
    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(true);
    expect(DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(DATASET_A)).toBe(
      true,
    );
    expect(LocationReadScope.getTrackedJoinedDatasetIds()).toContain(DATASET_A);

    // Safe replacement reload clears both forced-reload and invalid state.
    DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(DATASET_A);
    QueryableRelationColumns.remember({
      datasetId: DATASET_A,
      columns: "all",
      staleAt: undefined,
      projectionKey: "safe-reloaded-key",
    });
    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(false);
    expect(DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(DATASET_A)).toBe(
      false,
    );
  });

  it("never drops a dataset reloaded under the new epoch when revokeWorkspace cleanup acquires the lease", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketBeforeRevoke = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    markLocationLookupTracked(DATASET_A);
    LocationReadScope.trackJoinedDataset({
      datasetId: DATASET_A,
      ticket: ticketBeforeRevoke,
    });

    const leaseEntered = _createDeferred();
    const releaseActiveLease = _createDeferred();
    const activeWork =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_A],
        operation: async () => {
          leaseEntered.resolve();
          await releaseActiveLease.promise;
          // Reload under the post-revocation epoch within the same session
          // generation before the queued workspace cleanup acquires the lease.
          const ticketAfterRevoke = LocationReadScope.capture({
            userId: USER_A,
            workspaceId: WORKSPACE_ID,
            datasetId: DATASET_A,
          });
          DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(
            DATASET_A,
          );
          QueryableRelationColumns.remember({
            datasetId: DATASET_A,
            columns: "all",
            staleAt: undefined,
            projectionKey: "post-workspace-revoke-reload",
          });
          LocationReadScope.trackJoinedDataset({
            datasetId: DATASET_A,
            ticket: ticketAfterRevoke,
          });
        },
      });
    await leaseEntered.promise;

    try {
      LocationReadScope.revokeWorkspace(WORKSPACE_ID);
    } finally {
      releaseActiveLease.resolve();
    }
    await activeWork;
    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(hasTrackedLocationLookup(DATASET_A)).toBe(true);
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_A,
        projectionKey: "post-workspace-revoke-reload",
      }),
    ).toBe(true);
  });
});
