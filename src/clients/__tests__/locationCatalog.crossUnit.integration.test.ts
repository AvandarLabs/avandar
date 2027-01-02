/**
 * Cross-unit integration tests covering online retry isolation on runner
 * catalog reads, in-flight cold-read preservation during `INITIAL_SESSION`
 * boot races and `USER_UPDATED`, `ALWAYS_REFETCH_ON_MOUNT` revalidation, and
 * mounted `QueryObserver` retention across `LocationReadScope` revocations.
 */

import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushMacrotask } from "@/clients/__tests__/locationCatalog.authCancel.fixtures";
import {
  CATALOG_DATASET_1,
  CATALOG_DATASET_2,
  CATALOG_USER_A,
  CATALOG_USER_B,
  CATALOG_WORKSPACE_1,
  createDeferred,
  createLocationCatalogHarness,
  makeCatalogBinding,
  makeCatalogDbRow,
  parseDbRows,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { LocationCatalogHarness } from "@/clients/__tests__/locationCatalog.fixtures";

const SIX_MINUTES_MS = 6 * 60 * 1000;
const BINDING_KEY_1 = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
  datasetId: CATALOG_DATASET_1,
});
const BINDING_KEY_2 = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
  datasetId: CATALOG_DATASET_2,
});
const FOUND_KEY_2 = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
  datasetId: CATALOG_DATASET_2,
});
const BINDING_GB = makeCatalogBinding({ countryCode: "gb" });
const BINDING_US = makeCatalogBinding({ countryCode: "us" });
const BINDING_FR = makeCatalogBinding({ countryCode: "fr" });
const BINDING_DE = makeCatalogBinding({ countryCode: "de" });
const ROW_1 = makeCatalogDbRow({
  id: "c2700061-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});
const ROW_1_DUP = makeCatalogDbRow({
  id: "c2700062-0000-4000-8000-000000000002",
  addressKey: "10 downing st",
});

let harness: LocationCatalogHarness | undefined;
let extraQueryClient: QueryClient | undefined;

function _createOnlineRetryQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: SIX_MINUTES_MS,
        networkMode: "offlineFirst",
        retryDelay: 0,
        retry: (failureCount, error) => {
          const isAuthDenial =
            error instanceof WorkspaceMembershipDeniedError ||
            error instanceof WorkspaceRelationsDeniedError ||
            error instanceof LocationReadScopeError;
          return !isAuthDenial && failureCount < 1;
        },
      },
    },
  });
}

function _captureTicketForUserA() {
  return LocationReadScope.capture({
    userId: CATALOG_USER_A,
    workspaceId: CATALOG_WORKSPACE_1,
    datasetId: CATALOG_DATASET_1,
  });
}

function _setBindingForDatasets(
  options: Readonly<{
    harness: LocationCatalogHarness;
    dataset1Binding: DatasetGeocodingBinding.T;
  }>,
): void {
  options.harness.setBindingResult(async (datasetId) => {
    return datasetId === CATALOG_DATASET_2
      ? makeCatalogBinding({ datasetId })
      : options.dataset1Binding;
  });
}

function _mountDataset1BindingObserver(activeHarness: LocationCatalogHarness) {
  const observer = new QueryObserver(
    activeHarness.queryClient,
    CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
  );
  const unsub = observer.subscribe(() => {});
  return { observer, unsub };
}

afterEach(async () => {
  await harness?.cleanup();
  extraQueryClient?.clear();
  harness = undefined;
  extraQueryClient = undefined;
});

describe("locationCatalog runner retry isolation", () => {
  it("rejects runner binding and found reads on first failure without retrying into dataset-only auth fallback", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    extraQueryClient = _createOnlineRetryQueryClient();
    const getDatasetByIdSpy = vi.fn(async ({ id }: { id: Dataset.Id }) => {
      return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
    });
    const assertMembershipSpy = vi.fn(async () => {
      return CATALOG_USER_A;
    });
    const assertRelationsSpy = vi.fn(
      async ({
        referencedDatasetIds,
      }: Readonly<{ referencedDatasetIds: readonly string[] }>) => {
        return [...referencedDatasetIds] as Dataset.Id[];
      },
    );
    LocationReadScope.setDependenciesForTest({ queryClient: extraQueryClient });
    CatalogReads.setDependenciesForTest({
      queryClient: extraQueryClient,
      getDatasetById: getDatasetByIdSpy,
      assertMembershipFn: assertMembershipSpy,
      assertRelationsFn: assertRelationsSpy,
    });
    const ticket = _captureTicketForUserA();

    let bindingAttempt = 0;
    harness.setBindingResult(async () => {
      bindingAttempt += 1;
      if (bindingAttempt === 1) {
        throw { code: "42501", message: "permission denied" };
      }
      return BINDING_GB;
    });
    await expect(CatalogReads.readGeocodingBinding(ticket)).rejects.toThrow(
      "Failed to read location settings",
    );
    expect(harness.getBindingCalls()).toBe(1);
    expect(getDatasetByIdSpy).not.toHaveBeenCalled();
    expect(assertMembershipSpy).not.toHaveBeenCalled();
    expect(assertRelationsSpy).not.toHaveBeenCalled();

    let foundAttempt = 0;
    harness.setFoundClientOptions({
      onPage: () => {
        foundAttempt += 1;
        return foundAttempt === 1 ? [ROW_1, ROW_1_DUP] : [ROW_1];
      },
    });
    const bindingCallsBeforeFound = harness.getBindingCalls();
    // The refused settings read ended the first ticket's access.
    const ticketAfterRefusal = _captureTicketForUserA();
    await expect(
      CatalogReads.readFoundLocations(ticketAfterRefusal, BINDING_GB),
    ).rejects.toThrow("Found location rows contain duplicate address keys");
    expect(harness.getFoundWebQueries()).toBe(1);
    expect(harness.getBindingCalls()).toBe(bindingCallsBeforeFound);
    expect(getDatasetByIdSpy).not.toHaveBeenCalled();
    expect(assertMembershipSpy).not.toHaveBeenCalled();
    expect(assertRelationsSpy).not.toHaveBeenCalled();
  });
});

describe("locationCatalog boot and USER_UPDATED purge preservation", () => {
  it("preserves in-flight cold reads across INITIAL_SESSION boot race while purging unowned hydrated entries", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    LocationReadScope.resetForTest();
    LocationReadScope.setDependenciesForTest({
      queryClient: harness.queryClient,
      duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
      waitForPlatform: () => {
        return Promise.resolve("web");
      },
      isDesktop: () => {
        return false;
      },
    });
    LocationReadScope.syncAuthenticatedUser(CATALOG_USER_A);

    harness.queryClient.setQueryData(
      BINDING_KEY_2,
      makeCatalogBinding({ datasetId: CATALOG_DATASET_2, countryCode: "zz" }),
    );
    const bindingStarted = createDeferred<void>();
    const bindingDeferred = createDeferred<
      DatasetGeocodingBinding.T | undefined
    >();
    harness.setBindingResult(() => {
      bindingStarted.resolve();
      return bindingDeferred.promise;
    });
    const foundStarted = createDeferred<void>();
    const foundDeferred = createDeferred<unknown[]>();
    harness.setFoundClientOptions({
      onPage: () => {
        foundStarted.resolve();
        return foundDeferred.promise;
      },
    });

    const { observer: bindingObserver, unsub: unsubBinding } =
      _mountDataset1BindingObserver(harness);
    const foundPromise = CatalogReads.readFoundLocations(
      _captureTicketForUserA(),
      BINDING_GB,
    );
    await Promise.all([bindingStarted.promise, foundStarted.promise]);

    LocationReadScope.onAuthChange("INITIAL_SESSION", CATALOG_USER_A);

    const cache = harness.queryClient.getQueryCache();
    expect(cache.find({ queryKey: BINDING_KEY_2 })).toBeUndefined();
    expect(cache.find({ queryKey: BINDING_KEY_1 })).toBe(
      bindingObserver.getCurrentQuery(),
    );

    bindingDeferred.resolve(BINDING_GB);
    foundDeferred.resolve([ROW_1]);
    expect(await foundPromise).toEqual(parseDbRows([ROW_1]));
    await vi.waitFor(() => {
      expect(bindingObserver.getCurrentResult().data).toEqual(BINDING_GB);
    });
    expect(QueryableRelationColumns.isReloadRequired(CATALOG_DATASET_1)).toBe(
      false,
    );
    unsubBinding();
  });

  it("preserves in-flight cold reads across USER_UPDATED while purging unowned hydrated entries", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    harness.queryClient.setQueryData(FOUND_KEY_2, parseDbRows([ROW_1]));

    const bindingStarted = createDeferred<void>();
    const bindingDeferred = createDeferred<
      DatasetGeocodingBinding.T | undefined
    >();
    harness.setBindingResult(() => {
      bindingStarted.resolve();
      return bindingDeferred.promise;
    });

    const pendingBinding = CatalogReads.readGeocodingBinding(
      _captureTicketForUserA(),
    );
    await bindingStarted.promise;

    LocationReadScope.onAuthChange("USER_UPDATED", CATALOG_USER_A);

    expect(
      harness.queryClient.getQueryCache().find({ queryKey: FOUND_KEY_2 }),
    ).toBeUndefined();
    bindingDeferred.resolve(BINDING_FR);
    expect(await pendingBinding).toEqual(BINDING_FR);
  });
});

describe("locationCatalog ALWAYS_REFETCH_ON_MOUNT revalidation", () => {
  it("hits transport on mount with ALWAYS_REFETCH_ON_MOUNT while default mount reuses fresh binding", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    harness.setBindingResult(async () => {
      return BINDING_GB;
    });
    expect(await harness.readBinding("runner")).toEqual(BINDING_GB);
    expect(harness.getBindingCalls()).toBe(1);

    harness.setBindingResult(async () => {
      return BINDING_US;
    });
    const { observer: defaultObserver, unsub: unsubDefault } =
      _mountDataset1BindingObserver(harness);
    await vi.waitFor(() => {
      expect(defaultObserver.getCurrentResult().fetchStatus).toBe("idle");
      expect(defaultObserver.getCurrentResult().data).toEqual(BINDING_GB);
    });
    expect(harness.getBindingCalls()).toBe(1);
    unsubDefault();

    const alwaysObserver = new QueryObserver(harness.queryClient, {
      ...CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ...ALWAYS_REFETCH_ON_MOUNT,
    });
    const unsubAlways = alwaysObserver.subscribe(() => {});
    await vi.waitFor(() => {
      expect(alwaysObserver.getCurrentResult().data).toEqual(BINDING_US);
    });
    expect(harness.getBindingCalls()).toBe(2);
    unsubAlways();
  });
});

describe("locationCatalog observer retention across scope revocations", () => {
  it("keeps mounted observers attached across reconnect, TOKEN_REFRESHED, and revoke while removing unobserved queries", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const cache = harness.queryClient.getQueryCache();
    _setBindingForDatasets({ harness, dataset1Binding: BINDING_GB });

    const { observer, unsub } = _mountDataset1BindingObserver(harness);
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(BINDING_GB);
    });
    const liveQuery = observer.getCurrentQuery();
    await harness.readBinding("runner", CATALOG_DATASET_2);

    _setBindingForDatasets({ harness, dataset1Binding: BINDING_US });
    LocationReadScope.onReconnect();
    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(cache.find({ queryKey: BINDING_KEY_1 })).toBe(liveQuery);
    expect(cache.find({ queryKey: BINDING_KEY_2 })?.state.data).toBeUndefined();
    expect(cache.find({ queryKey: BINDING_KEY_2 })?.state.isInvalidated).toBe(
      true,
    );
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(BINDING_US);
    });

    // Bare web TOKEN_REFRESHED preserves mounted observer without clearing it.
    LocationReadScope.onAuthChange("TOKEN_REFRESHED", CATALOG_USER_A);
    expect(observer.getCurrentResult().data).toEqual(BINDING_US);

    await harness.readBinding("runner", CATALOG_DATASET_2);
    _setBindingForDatasets({ harness, dataset1Binding: BINDING_FR });
    LocationReadScope.onAuthChange("TOKEN_REFRESHED", CATALOG_USER_A, {
      mirrorRefreshed: true,
    });
    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(cache.find({ queryKey: BINDING_KEY_1 })).toBe(liveQuery);
    expect(cache.find({ queryKey: BINDING_KEY_2 })).toBeUndefined();
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(BINDING_FR);
    });

    await harness.readBinding("runner", CATALOG_DATASET_2);
    LocationReadScope.revoke(CATALOG_DATASET_2);
    expect(cache.find({ queryKey: BINDING_KEY_2 })).toBeUndefined();
    LocationReadScope.revoke(CATALOG_DATASET_1);
    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(cache.find({ queryKey: BINDING_KEY_1 })).toBe(liveQuery);
    _setBindingForDatasets({ harness, dataset1Binding: BINDING_DE });
    await harness.queryClient.refetchQueries({ queryKey: BINDING_KEY_1 });
    expect(observer.getCurrentResult().data).toEqual(BINDING_DE);
    unsub();
  });

  it("cancels an observed in-flight User A fetch on sign-out and allows immediate User B read without cross-user deduplication", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const cache = harness.queryClient.getQueryCache();
    const startedA = createDeferred<void>();
    const deferredA = createDeferred<DatasetGeocodingBinding.T | undefined>();
    let callCount = 0;
    harness.setBindingResult(() => {
      callCount += 1;
      if (callCount === 1) {
        startedA.resolve();
        return deferredA.promise;
      }
      return Promise.resolve(BINDING_US);
    });

    const { observer, unsub } = _mountDataset1BindingObserver(harness);
    await startedA.promise;
    const liveQuery = observer.getCurrentQuery();

    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(liveQuery.state.fetchStatus).toBe("idle");
    expect(cache.find({ queryKey: BINDING_KEY_1 })).toBe(liveQuery);

    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_B);
    expect(await harness.readBinding("runner")).toEqual(BINDING_US);
    expect(callCount).toBe(2);
    expect(observer.getCurrentResult().data).toEqual(BINDING_US);

    deferredA.resolve(BINDING_GB);
    await flushMacrotask();
    expect(harness.queryClient.getQueryData(BINDING_KEY_1)).toEqual(BINDING_US);
    expect(observer.getCurrentResult().data).toEqual(BINDING_US);
    unsub();
  });
});
