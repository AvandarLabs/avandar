/**
 * Tests `LocationReadScope` ticket capture, auth generation transitions,
 * QueryCache revocation, unowned entry eviction, and async authorization.
 */

import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";

const USER_A = "11111111-1111-4111-8111-111111111111" as User.Id;
const USER_B = "22222222-2222-4222-8222-222222222222" as User.Id;
const WORKSPACE_ID = "33333333-3333-4333-8333-333333333333" as Workspace.Id;
const DATASET_A = "44444444-4444-4444-8444-444444444444" as Dataset.Id;
const DATASET_B = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const BINDING_KEY_A = [
  "DatasetGeocodingBindingClient",
  "getByDatasetId",
  { datasetId: DATASET_A },
] as const;
const FOUND_KEY_A = [
  "GeocodedAddressClient",
  "getAllByDatasetId",
  { datasetId: DATASET_A },
] as const;
const FOUND_KEY_B = [
  "GeocodedAddressClient",
  "getAllByDatasetId",
  { datasetId: DATASET_B },
] as const;
const WORKSPACES_KEY = [
  "WorkspaceClient",
  "getWorkspacesOfCurrentUser",
] as const;
const DATASETS_KEY = ["DatasetClient", "getAll", WORKSPACE_ID] as const;
const COLUMNS_KEY = ["DatasetColumnClient", "getAll", DATASET_A] as const;
const CONCEPTS_KEY = ["ConceptClient", "getAll", WORKSPACE_ID] as const;
function _createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Number.POSITIVE_INFINITY,
      },
    },
  });
  LocationReadScope.resetForTest();
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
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
  queryClient.clear();
});

describe("LocationReadScope auth generations and tickets", () => {
  it("captures an immutable ticket and rejects obsolete session and dataset epochs", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketA = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
      platform: "desktop",
    });

    expect(Object.isFrozen(ticketA)).toBe(true);
    expect(ticketA).toEqual({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
      sessionGeneration: LocationReadScope.getSessionGeneration(),
      datasetEpoch: LocationReadScope.getDatasetEpoch(DATASET_A),
      platform: "desktop",
    });
    expect(() => {
      LocationReadScope.assertCurrent(ticketA);
    }).not.toThrow();

    LocationReadScope.revoke(DATASET_A);
    expect(() => {
      LocationReadScope.assertCurrent(ticketA);
    }).toThrow(LocationReadScopeError);
    expect(LocationReadScope.isCurrent(ticketA)).toBe(false);
  });

  it("advances generation synchronously on sign-out, account replacement, same-account login, and missing identity", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const gen1 = LocationReadScope.getSessionGeneration();
    const ticket1 = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });

    // Same-account new login advances generation synchronously.
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const gen2 = LocationReadScope.getSessionGeneration();
    expect(gen2).toBeGreaterThan(gen1);
    expect(() => {
      LocationReadScope.assertCurrent(ticket1);
    }).toThrow(LocationReadScopeError);

    // Account replacement advances generation and rejects old owner.
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    const gen3 = LocationReadScope.getSessionGeneration();
    expect(gen3).toBeGreaterThan(gen2);
    expect(() => {
      LocationReadScope.capture({
        userId: USER_A,
        workspaceId: WORKSPACE_ID,
        datasetId: DATASET_A,
      });
    }).toThrow(LocationReadScopeError);

    // Sign-out advances generation and forbids capturing new tickets.
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    const gen4 = LocationReadScope.getSessionGeneration();
    expect(gen4).toBeGreaterThan(gen3);
    expect(() => {
      LocationReadScope.capture({
        userId: USER_B,
        workspaceId: WORKSPACE_ID,
        datasetId: DATASET_A,
      });
    }).toThrow(LocationReadScopeError);

    // Missing identity on any event advances generation and revokes.
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const gen5 = LocationReadScope.getSessionGeneration();
    LocationReadScope.onAuthChange("USER_UPDATED", "   ");
    expect(LocationReadScope.getSessionGeneration()).toBeGreaterThan(gen5);
    expect(LocationReadScope.isSignedOut()).toBe(true);
  });

  it("ignores a late INITIAL_SESSION read after a newer auth event", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    const genAfterSignIn = LocationReadScope.getSessionGeneration();
    const ticketB = LocationReadScope.capture({
      userId: USER_B,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });

    LocationReadScope.onAuthChange("INITIAL_SESSION", USER_A);

    expect(LocationReadScope.getSessionGeneration()).toBe(genAfterSignIn);
    expect(LocationReadScope.getAuthenticatedUserId()).toBe(USER_B);
    expect(() => {
      LocationReadScope.assertCurrent(ticketB);
    }).not.toThrow();

    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    const genAfterSignOut = LocationReadScope.getSessionGeneration();
    LocationReadScope.onAuthChange("INITIAL_SESSION", USER_A);
    expect(LocationReadScope.getSessionGeneration()).toBe(genAfterSignOut);
    expect(LocationReadScope.isSignedOut()).toBe(true);
  });

  it("advances generation on reconnect and authenticated refresh while keeping offline same-account scope intact otherwise", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketBeforeRefresh = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
      platform: "desktop",
    });

    // An unrelated offline refresh failure emits no auth/reconnect event, so
    // the same-account ticket remains usable for local mirror reads.
    expect(LocationReadScope.isCurrent(ticketBeforeRefresh)).toBe(true);

    // Desktop authenticated refresh invalidates prior cached reads.
    LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A);
    expect(LocationReadScope.isCurrent(ticketBeforeRefresh)).toBe(false);

    const ticketAfterRefresh = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
      platform: "desktop",
    });
    LocationReadScope.onReconnect();
    expect(LocationReadScope.isCurrent(ticketAfterRefresh)).toBe(false);
  });
});

describe("LocationReadScope query cache cleanup and observer clearing", () => {
  it("cancels, resets observer data, removes both location prefixes, and invalidates auth/column prefixes on owner change", async () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketA = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    queryClient.setQueryData(BINDING_KEY_A, { id: "binding-a" });
    queryClient.setQueryData(WORKSPACES_KEY, [{ id: WORKSPACE_ID }]);
    queryClient.setQueryData(DATASETS_KEY, [{ id: DATASET_A }]);
    queryClient.setQueryData(COLUMNS_KEY, [{ id: "col-1" }]);
    queryClient.setQueryData(CONCEPTS_KEY, [{ id: "concept-1" }]);

    const bindingQuery = queryClient.getQueryCache().find({
      queryKey: BINDING_KEY_A,
    });
    expect(bindingQuery).toBeDefined();
    LocationReadScope.recordQueryScope({
      query: bindingQuery!,
      ticket: ticketA,
    });

    const bindingObserver = new QueryObserver(queryClient, {
      queryKey: BINDING_KEY_A,
      enabled: false,
    });
    const unsubscribeObserver = bindingObserver.subscribe(() => {});
    expect(bindingObserver.getCurrentResult().data).toEqual({
      id: "binding-a",
    });

    const deferredFound = _createDeferred<Array<{ id: string }>>();
    const pendingFoundFetch = queryClient
      .fetchQuery({
        queryKey: FOUND_KEY_A,
        queryFn: () => {
          return deferredFound.promise;
        },
      })
      .catch(() => {
        return "cancelled";
      });

    // Switch account synchronously while the found read is still in flight.
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);

    expect(bindingObserver.getCurrentResult().data).toBeUndefined();
    expect(queryClient.getQueryData(BINDING_KEY_A)).toBeUndefined();
    expect(queryClient.getQueryData(FOUND_KEY_A)).toBeUndefined();
    expect(LocationReadScope.getQueryScope(bindingQuery!)).toBeUndefined();

    // Authorization and column entries are invalidated before new cache hits.
    [WORKSPACES_KEY, DATASETS_KEY, COLUMNS_KEY, CONCEPTS_KEY].forEach((key) => {
      const entry = queryClient.getQueryCache().find({ queryKey: key });
      expect(entry?.state.isInvalidated).toBe(true);
    });

    // Late resolution from the cancelled request must not populate the cache.
    deferredFound.resolve([{ id: "stale-from-user-a" }]);
    await pendingFoundFetch;
    expect(queryClient.getQueryData(FOUND_KEY_A)).toBeUndefined();
    unsubscribeObserver();
  });

  it("evicts unowned hydrated location entries and scopes dataset revocation to that dataset", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const ticketA = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    const ticketB = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_B,
    });

    // Hydrated entry with no scope record must never be treated as owned.
    queryClient.setQueryData(BINDING_KEY_A, { id: "hydrated-unowned" });
    const hydratedQuery = queryClient.getQueryCache().find({
      queryKey: BINDING_KEY_A,
    })!;
    expect(
      LocationReadScope.hasCurrentQueryScope({
        query: hydratedQuery,
        ticket: ticketA,
      }),
    ).toBe(false);
    expect(
      LocationReadScope.evictUnownedLocationEntry({
        queryClient,
        queryKey: BINDING_KEY_A,
        ticket: ticketA,
      }),
    ).toBe(true);
    expect(queryClient.getQueryData(BINDING_KEY_A)).toBeUndefined();

    // Dataset-scoped revocation removes only DATASET_A and leaves DATASET_B.
    queryClient.setQueryData(FOUND_KEY_A, [{ id: "row-a" }]);
    queryClient.setQueryData(FOUND_KEY_B, [{ id: "row-b" }]);
    const queryA = queryClient.getQueryCache().find({ queryKey: FOUND_KEY_A })!;
    const queryB = queryClient.getQueryCache().find({ queryKey: FOUND_KEY_B })!;
    LocationReadScope.recordQueryScope({ query: queryA, ticket: ticketA });
    LocationReadScope.recordQueryScope({ query: queryB, ticket: ticketB });

    LocationReadScope.revoke(DATASET_A);

    expect(queryClient.getQueryData(FOUND_KEY_A)).toBeUndefined();
    expect(queryClient.getQueryData(FOUND_KEY_B)).toEqual([{ id: "row-b" }]);
    expect(LocationReadScope.isCurrent(ticketB)).toBe(true);
  });

  it("waits for platform readiness and rejects sign-out while waiting for IPC before any auth or backend transport", async () => {
    const platformDeferred = _createDeferred<Platform>();
    const assertMembershipFn = vi.fn(async () => {
      return USER_A;
    });
    const assertRelationsFn = vi.fn(async () => {
      return [DATASET_A];
    });
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);

    const authPromise = LocationReadScope.authorizeDatasetRead({
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
      waitForPlatformFn: () => {
        return platformDeferred.promise;
      },
      assertMembershipFn,
      assertRelationsFn,
      queryClient,
    });

    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    platformDeferred.resolve("desktop");

    await expect(authPromise).rejects.toThrow(LocationReadScopeError);
    expect(assertMembershipFn).not.toHaveBeenCalled();
    expect(assertRelationsFn).not.toHaveBeenCalled();
  });

  it("rejects verifyWorkspaceSessionEntry when generation, workspace epoch, or sign-out advanced across membership", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
    const generationBefore = LocationReadScope.getSessionGeneration();
    const signOutSequenceBefore = LocationReadScope.getSignOutSequence();
    const workspaceEpochBefore =
      LocationReadScope.getWorkspaceEpoch(WORKSPACE_ID);

    expect(
      LocationReadScope.verifyWorkspaceSessionEntry({
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        generationBefore,
        signOutSequenceBefore,
        workspaceEpochBefore,
      }),
    ).toEqual({
      sessionGeneration: generationBefore,
      workspaceEpoch: workspaceEpochBefore,
    });

    LocationReadScope.revokeWorkspace(WORKSPACE_ID);
    expect(() => {
      LocationReadScope.verifyWorkspaceSessionEntry({
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        generationBefore,
        signOutSequenceBefore,
        workspaceEpochBefore,
      });
    }).toThrow(LocationReadScopeError);

    const epochAfterRevoke = LocationReadScope.getWorkspaceEpoch(WORKSPACE_ID);
    LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A);
    expect(() => {
      LocationReadScope.verifyWorkspaceSessionEntry({
        workspaceId: WORKSPACE_ID,
        userId: USER_A,
        generationBefore,
        signOutSequenceBefore,
        workspaceEpochBefore: epochAfterRevoke,
      });
    }).toThrow(LocationReadScopeError);
  });
});
