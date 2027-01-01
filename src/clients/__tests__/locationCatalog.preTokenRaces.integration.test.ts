/**
 * Integration tests covering late-resolving cancelled pre-token component
 * reads (slow `DatasetClient.getById` and slow binding reads) across
 * `staleTime: 0`, explicit `refetch()`, and in-flight Request 2 protection.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";
import {
  CATALOG_DATASET_1,
  CATALOG_WORKSPACE_1,
  catchRejection,
  createDeferred,
  createLocationCatalogHarness,
  makeCatalogBinding,
  makeCatalogDbRow,
  parseDbRows,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocationCatalogHarness } from "@/clients/__tests__/locationCatalog.fixtures";

const SIX_MINUTES_MS = 6 * 60 * 1000;
const ROW_1 = makeCatalogDbRow({
  id: "c2700031-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});

let harness: LocationCatalogHarness | undefined;

async function _flushSettledHandlers(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

afterEach(async () => {
  await harness?.cleanup();
  harness = undefined;
});

describe("locationCatalog late-resolving cancelled pre-token component reads", () => {
  it("preserves authoritative [] and null when cancelled Request 1 resolves pre-token auth or binding late at staleTime 0", async () => {
    harness = createLocationCatalogHarness({ staleTime: 0 });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });

    // 1. Slow getDatasetById resolves late after Request 2 published `[]`.
    const slowAuthFound = createDeferred<Dataset.T | undefined>();
    const slowAuthFoundStarted = createDeferred<void>();
    let authFoundCalls = 0;
    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        authFoundCalls += 1;
        if (authFoundCalls === 1) {
          slowAuthFoundStarted.resolve();
          return await slowAuthFound.promise;
        }
        return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
      },
    });
    harness.setBindingResult(async () => {
      return makeCatalogBinding();
    });
    harness.setFoundClientOptions({ pages: [[]] });

    const obsoleteFoundRead = catchRejection(
      harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    );
    await slowAuthFoundStarted.promise;
    await harness.queryClient.invalidateQueries({
      queryKey: foundKey,
      refetchType: "none",
    });
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual([]);
    const foundCallsBeforeResolve = harness.getFoundWebQueries();

    slowAuthFound.resolve({
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    } as Dataset.T);
    await obsoleteFoundRead;
    await _flushSettledHandlers();
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);
    expect(harness.getFoundWebQueries()).toBe(foundCallsBeforeResolve);

    // 2. Slow getDatasetById resolves late after Request 2 published
    // authoritative `null`.
    await harness.queryClient.invalidateQueries({
      queryKey: bindingKey,
      refetchType: "none",
    });
    const slowAuthBinding = createDeferred<Dataset.T | undefined>();
    const slowAuthBindingStarted = createDeferred<void>();
    let authBindingCalls = 0;
    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        authBindingCalls += 1;
        if (authBindingCalls === 1) {
          slowAuthBindingStarted.resolve();
          return await slowAuthBinding.promise;
        }
        return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
      },
    });
    harness.setBindingResult(async () => {
      return undefined;
    });

    const obsoleteBindingRead = catchRejection(
      harness.queryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    );
    await slowAuthBindingStarted.promise;
    await harness.queryClient.invalidateQueries({
      queryKey: bindingKey,
      refetchType: "none",
    });
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    ).toBeNull();
    const bindingCallsBeforeResolve = harness.getBindingCalls();

    slowAuthBinding.resolve({
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    } as Dataset.T);
    await obsoleteBindingRead;
    await _flushSettledHandlers();
    expect(harness.queryClient.getQueryData(bindingKey)).toBeNull();
    expect(harness.getBindingCalls()).toBe(bindingCallsBeforeResolve);

    // 3. Slow binding read inside getFoundLocationsQuery resolves late after
    // Request 2 published `[]`.
    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
      },
    });
    await harness.queryClient.invalidateQueries({
      queryKey: foundKey,
      refetchType: "none",
    });
    const slowBindingForFound = createDeferred<
      ReturnType<typeof makeCatalogBinding> | undefined
    >();
    const slowBindingForFoundStarted = createDeferred<void>();
    let bindingStepCalls = 0;
    harness.setBindingResult(() => {
      bindingStepCalls += 1;
      if (bindingStepCalls === 1) {
        slowBindingForFoundStarted.resolve();
        return slowBindingForFound.promise;
      }
      return Promise.resolve(makeCatalogBinding());
    });
    harness.setFoundClientOptions({ pages: [[]] });

    const obsoleteFoundWithSlowBinding = catchRejection(
      harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    );
    await slowBindingForFoundStarted.promise;
    await harness.queryClient.invalidateQueries({
      queryKey: foundKey,
      refetchType: "none",
    });
    await harness.queryClient.invalidateQueries({
      queryKey: bindingKey,
      refetchType: "none",
    });
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual([]);
    const foundCallsAfterStep3 = harness.getFoundWebQueries();

    slowBindingForFound.resolve(makeCatalogBinding());
    await obsoleteFoundWithSlowBinding;
    await _flushSettledHandlers();
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);
    expect(harness.getFoundWebQueries()).toBe(foundCallsAfterStep3);
  });

  it("does not kill an in-flight Request 2 or wipe explicit refetch [] when cancelled Request 1 resolves pre-token auth late at staleTime 6m", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const slowAuth1 = createDeferred<Dataset.T | undefined>();
    const slowAuth1Started = createDeferred<void>();
    let authCalls = 0;
    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        authCalls += 1;
        if (authCalls === 1) {
          slowAuth1Started.resolve();
          return await slowAuth1.promise;
        }
        return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
      },
    });
    harness.setBindingResult(async () => {
      return makeCatalogBinding();
    });

    const req2Transport = createDeferred<unknown[]>();
    const req2TransportStarted = createDeferred<void>();
    harness.setFoundClientOptions({
      onPage: () => {
        req2TransportStarted.resolve();
        return req2Transport.promise;
      },
    });

    const obsoleteReq1 = catchRejection(
      harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    );
    await slowAuth1Started.promise;
    await harness.queryClient.invalidateQueries({
      queryKey: foundKey,
      refetchType: "none",
    });

    const activeReq2 = harness.queryClient.fetchQuery(
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    await req2TransportStarted.promise;

    // Request 1's pre-token auth resolves while Request 2 is awaiting
    // transport.
    slowAuth1.resolve({
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    } as Dataset.T);
    await obsoleteReq1;
    await _flushSettledHandlers();

    req2Transport.resolve([ROW_1]);
    expect(await activeReq2).toEqual(parseDbRows([ROW_1]));
    expect(harness.queryClient.getQueryData(foundKey)).toEqual(
      parseDbRows([ROW_1]),
    );

    // Explicit observer.refetch() superseded by a newer refetch also protects
    // `[]`.
    const slowRefetchAuth = createDeferred<Dataset.T | undefined>();
    const slowRefetchStarted = createDeferred<void>();
    let refetchAuthCalls = 0;
    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        refetchAuthCalls += 1;
        if (refetchAuthCalls === 1) {
          slowRefetchStarted.resolve();
          return await slowRefetchAuth.promise;
        }
        return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
      },
    });
    harness.setFoundClientOptions({ pages: [[]] });
    const observer = new QueryObserver(
      harness.queryClient,
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    const refetch1 = observer.refetch();
    await slowRefetchStarted.promise;
    const refetch2 = await observer.refetch();
    expect(refetch2.data).toEqual([]);
    slowRefetchAuth.resolve({
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    } as Dataset.T);
    await refetch1;
    await _flushSettledHandlers();
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);
  });
});
