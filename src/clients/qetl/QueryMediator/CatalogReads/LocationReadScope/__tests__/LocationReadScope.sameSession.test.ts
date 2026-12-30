/**
 * Tests `LocationReadScope` same-session auth preservation, reconnect catalog
 * revalidation, session-ID replacement detection, and desktop mirror refresh
 * retirement of tracked joined datasets without dropping ordinary views.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  hasTrackedLocationLookup,
  markLocationLookupTracked,
  resetTrackedLocationLookupsForTest,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  BINDING_KEY_A,
  COLUMNS_KEY,
  CONCEPTS_KEY,
  createDeferred,
  DATASET_A,
  DATASET_B,
  DATASETS_KEY,
  FOUND_KEY_A,
  USER_A,
  USER_B,
  WORKSPACE_ID,
  WORKSPACES_KEY,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/__tests__/LocationReadScope.fixtures";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { LocationReadScopeEvent } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";

let queryClient: QueryClient;
let dropTableViewAndFileMock: ReturnType<typeof vi.fn>;

function _seedOwnedLocationCaches(): void {
  const ticket = LocationReadScope.capture({
    userId: USER_A,
    workspaceId: WORKSPACE_ID,
    datasetId: DATASET_A,
    platform: "web",
  });
  [
    BINDING_KEY_A,
    FOUND_KEY_A,
    WORKSPACES_KEY,
    DATASETS_KEY,
    COLUMNS_KEY,
    CONCEPTS_KEY,
  ].forEach((key) => {
    queryClient.setQueryData(key, { ok: true });
  });
  [BINDING_KEY_A, FOUND_KEY_A].forEach((key) => {
    const query = queryClient.getQueryCache().find({ queryKey: key })!;
    LocationReadScope.recordQueryScope({ query, ticket });
  });
}

function _seedTrackedJoinedDatasetA(): void {
  LocationReadScope.onAuthChange("SIGNED_IN", USER_A, { sessionId: "sess-1" });
  const ticket = LocationReadScope.capture({
    userId: USER_A,
    workspaceId: WORKSPACE_ID,
    datasetId: DATASET_A,
  });
  markLocationLookupTracked(DATASET_A);
  LocationReadScope.trackJoinedDataset({ datasetId: DATASET_A, ticket });
}

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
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
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_B);
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
    waitForPlatform: async () => {
      return "web";
    },
    isDesktop: () => {
      return false;
    },
  });
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  LocationReadScope.resetForTest();
  QueryableRelationColumns.clear();
  resetTrackedLocationLookupsForTest();
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_A);
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_B);
  queryClient.clear();
});

describe("LocationReadScope same-session auth and reconnect", () => {
  it("keeps sessionGeneration and active ticket intact on same-session SIGNED_IN, same-session TOKEN_REFRESHED, and browser reconnect", () => {
    LocationReadScope.onAuthChange("INITIAL_SESSION", USER_A, {
      sessionId: "sess-1",
    });
    const gen1 = LocationReadScope.getSessionGeneration();
    const ticket = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
      platform: "web",
    });
    const ordinaryKey = ["OrdinaryViewClient", "getOne", DATASET_A] as const;
    _seedOwnedLocationCaches();
    queryClient.setQueryData(ordinaryKey, { ok: true });

    const cancelSpy = vi.spyOn(queryClient, "cancelQueries");
    const events: LocationReadScopeEvent[] = [];
    const unsub = LocationReadScope.subscribe((event) => {
      events.push(event);
    });
    try {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_A, {
        sessionId: "sess-1",
      });
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A, {
        sessionId: "sess-1",
      });
      expect(LocationReadScope.getSessionGeneration()).toBe(gen1);
      expect(LocationReadScope.isCurrent(ticket)).toBe(true);
      expect(events).toEqual([]);

      LocationReadScope.onReconnect();
      expect(LocationReadScope.getSessionGeneration()).toBe(gen1);
      expect(LocationReadScope.isCurrent(ticket)).toBe(true);
      expect(cancelSpy).not.toHaveBeenCalled();
      expect(events).toEqual([
        {
          scope: "catalog",
          reason: "reconnect",
          sessionGeneration: gen1,
          authenticatedUserId: USER_A,
        },
      ]);
      [
        BINDING_KEY_A,
        FOUND_KEY_A,
        WORKSPACES_KEY,
        DATASETS_KEY,
        COLUMNS_KEY,
        CONCEPTS_KEY,
      ].forEach((key) => {
        expect(
          queryClient.getQueryCache().find({ queryKey: key })?.state
            .isInvalidated,
        ).toBe(true);
      });
      expect(
        queryClient.getQueryCache().find({ queryKey: ordinaryKey })?.state
          .isInvalidated,
      ).toBe(false);
    } finally {
      unsub();
    }
  });

  it("advances sessionGeneration and revokes caches on new same-user login with a different sessionId, absent sessionId, owner switch, or sign-out", () => {
    LocationReadScope.onAuthChange("INITIAL_SESSION", USER_A, {
      sessionId: "sess-1",
    });
    const gen1 = LocationReadScope.getSessionGeneration();
    const ticket1 = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    queryClient.setQueryData(BINDING_KEY_A, { id: "binding-1" });

    LocationReadScope.onAuthChange("SIGNED_IN", USER_A, {
      sessionId: "sess-2",
    });
    const gen2 = LocationReadScope.getSessionGeneration();
    expect(gen2).toBeGreaterThan(gen1);
    expect(LocationReadScope.isCurrent(ticket1)).toBe(false);
    expect(queryClient.getQueryData(BINDING_KEY_A)).toBeUndefined();

    LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A, {
      sessionId: "sess-3",
    });
    const gen3 = LocationReadScope.getSessionGeneration();
    expect(gen3).toBeGreaterThan(gen2);

    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const gen4 = LocationReadScope.getSessionGeneration();
    expect(gen4).toBeGreaterThan(gen3);

    LocationReadScope.onAuthChange("SIGNED_IN", USER_B, {
      sessionId: "sess-4",
    });
    const gen5 = LocationReadScope.getSessionGeneration();
    expect(gen5).toBeGreaterThan(gen4);
    expect(() => {
      LocationReadScope.capture({
        userId: USER_A,
        workspaceId: WORKSPACE_ID,
        datasetId: DATASET_A,
      });
    }).toThrow(LocationReadScopeError);

    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    expect(LocationReadScope.getSessionGeneration()).toBeGreaterThan(gen5);
    expect(LocationReadScope.isSignedOut()).toBe(true);
  });

  it("retires tracked joined views and clears location proofs on mirrorRefreshed: true without dropping ordinary unjoined views", async () => {
    LocationSnapshots.ensureObserved(queryClient);
    _seedTrackedJoinedDatasetA();
    const ticketA = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    const genBefore = LocationReadScope.getSessionGeneration();
    QueryableRelationColumns.remember({
      datasetId: DATASET_A,
      columns: "all",
      staleAt: undefined,
      projectionKey: "joined-key",
    });
    QueryableRelationColumns.remember({
      datasetId: DATASET_B,
      columns: "all",
      staleAt: undefined,
      projectionKey: "ordinary-unjoined-key",
    });
    queryClient.setQueryData(BINDING_KEY_A, { id: "binding-a" });
    const bindingQuery = queryClient
      .getQueryCache()
      .find({ queryKey: BINDING_KEY_A })!;
    LocationReadScope.recordQueryScope({
      query: bindingQuery,
      ticket: ticketA,
    });

    LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A, {
      mirrorRefreshed: true,
    });

    expect(LocationReadScope.getSessionGeneration()).toBe(genBefore);
    expect(QueryableRelationColumns.isReloadRequired(DATASET_A)).toBe(true);
    expect(
      DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(DATASET_A),
    ).toBe(true);
    expect(QueryableRelationColumns.isReloadRequired(DATASET_B)).toBe(false);
    expect(
      DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(DATASET_B),
    ).toBe(false);
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_B,
        projectionKey: "ordinary-unjoined-key",
      }),
    ).toBe(true);
    expect(queryClient.getQueryData(BINDING_KEY_A)).toBeUndefined();
    expect(LocationReadScope.getQueryScope(bindingQuery)).toBeUndefined();

    await LocationReadScope.flushPendingCleanups();
    expect(dropTableViewAndFileMock).toHaveBeenCalledTimes(1);
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: DATASET_A }),
    );
  });

  it("never drops a joined dataset reloaded after mirrorRefreshed while a lease was held", async () => {
    _seedTrackedJoinedDatasetA();
    const leaseEntered = createDeferred();
    const releaseLease = createDeferred();
    const activeWork =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_A],
        operation: async () => {
          leaseEntered.resolve();
          await releaseLease.promise;
          const ticket = LocationReadScope.capture({
            userId: USER_A,
            workspaceId: WORKSPACE_ID,
            datasetId: DATASET_A,
          });
          DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(
            DATASET_A,
          );
          LocationReadScope.trackJoinedDataset({
            datasetId: DATASET_A,
            ticket,
          });
        },
      });
    await leaseEntered.promise;

    try {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A, {
        mirrorRefreshed: true,
      });
    } finally {
      releaseLease.resolve();
    }
    await activeWork;
    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(hasTrackedLocationLookup(DATASET_A)).toBe(true);
  });

  it("rejects pre-refresh joined ticket commits after mirrorRefreshed while preserving ordinary tickets and retiring the stale joined lookup", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A, {
      sessionId: "sess-1",
    });
    const genBefore = LocationReadScope.getSessionGeneration();
    const preRefreshJoinedTicket = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    const ordinaryTicket = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_B,
    });
    markLocationLookupTracked(DATASET_A);

    const leaseEntered = createDeferred();
    const releaseLease = createDeferred();
    let commitError: unknown;
    const activePreRefreshLoad =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_A],
        operation: async () => {
          leaseEntered.resolve();
          await releaseLease.promise;
          try {
            LocationReadScope.trackJoinedDataset({
              datasetId: DATASET_A,
              ticket: preRefreshJoinedTicket,
            });
          } catch (error) {
            commitError = error;
          }
        },
      });
    await leaseEntered.promise;

    try {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A, {
        mirrorRefreshed: true,
      });
      expect(LocationReadScope.getSessionGeneration()).toBe(genBefore);
      expect(LocationReadScope.isCurrent(ordinaryTicket)).toBe(true);
      expect(LocationReadScope.isCurrent(preRefreshJoinedTicket)).toBe(false);
    } finally {
      releaseLease.resolve();
    }
    await activePreRefreshLoad;
    await LocationReadScope.flushPendingCleanups();

    expect(commitError).toBeInstanceOf(LocationReadScopeError);
    expect(dropTableViewAndFileMock).toHaveBeenCalledTimes(1);
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: DATASET_A }),
    );
  });
});
