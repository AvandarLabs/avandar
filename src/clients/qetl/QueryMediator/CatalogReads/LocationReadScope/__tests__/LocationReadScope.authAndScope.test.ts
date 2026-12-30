/**
 * Tests `LocationReadScope` ticket capture, auth generation transitions,
 * QueryCache revocation, unowned entry eviction, and async authorization.
 */

import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BINDING_KEY_A,
  COLUMNS_KEY,
  CONCEPTS_KEY,
  createDeferred,
  DATASET_A,
  DATASET_B,
  DATASETS_KEY,
  FOUND_KEY_A,
  FOUND_KEY_B,
  USER_A,
  USER_B,
  WORKSPACE_ID,
  WORKSPACES_KEY,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/__tests__/LocationReadScope.fixtures";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationReadScopeEvent } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Platform } from "$/platform/types/Platform.types";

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

  it("clears location caches on desktop mirrorRefreshed while preserving ordinary tickets on bare web TOKEN_REFRESHED", () => {
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A, {
      sessionId: "sess-1",
    });
    const ticket = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
      platform: "desktop",
    });
    queryClient.setQueryData(BINDING_KEY_A, { id: "binding-a" });
    const genBefore = LocationReadScope.getSessionGeneration();

    // Bare web TOKEN_REFRESHED preserves ticket and cached location query.
    LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A);
    expect(LocationReadScope.getSessionGeneration()).toBe(genBefore);
    expect(LocationReadScope.isCurrent(ticket)).toBe(true);
    expect(queryClient.getQueryData(BINDING_KEY_A)).toEqual({
      id: "binding-a",
    });

    // Desktop mirror refresh clears location caches and emits catalog event.
    const events: LocationReadScopeEvent[] = [];
    const unsub = LocationReadScope.subscribe((event) => {
      events.push(event);
    });
    try {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A, {
        mirrorRefreshed: true,
      });
      expect(LocationReadScope.getSessionGeneration()).toBe(genBefore);
      expect(LocationReadScope.isCurrent(ticket)).toBe(true);
      expect(queryClient.getQueryData(BINDING_KEY_A)).toBeUndefined();
      expect(events).toEqual([
        {
          scope: "catalog",
          reason: "mirror-refresh",
          sessionGeneration: genBefore,
          authenticatedUserId: USER_A,
        },
      ]);
    } finally {
      unsub();
    }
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

    const deferredFound = createDeferred<Array<{ id: string }>>();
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
    const platformDeferred = createDeferred<Platform>();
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
    LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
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
