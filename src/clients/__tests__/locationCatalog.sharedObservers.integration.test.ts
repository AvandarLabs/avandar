/**
 * Integration tests verifying shared query option restoration after runner
 * reads (no stranded runner `queryFn` or stale binding replay), mounted
 * `QueryObserver` retention across runner evictions and binding transitions,
 * and preservation of mounted `foundQuery` proofs when an unobserved
 * `bindingQuery` is garbage-collected.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import {
  CATALOG_DATASET_1,
  CATALOG_WORKSPACE_1,
  createDeferred,
  createLocationCatalogHarness,
  makeCatalogBinding,
  makeCatalogDbRow,
  parseDbRows,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocationCatalogHarness } from "@/clients/__tests__/locationCatalog.fixtures";

const SIX_MINUTES_MS = 6 * 60 * 1000;
const ROW_1 = makeCatalogDbRow({
  id: "c2700051-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});
const ROW_2 = makeCatalogDbRow({
  id: "c2700052-0000-4000-8000-000000000002",
  addressKey: "221b fiction lane",
});

let harness: LocationCatalogHarness | undefined;

afterEach(async () => {
  await harness?.cleanup();
  harness = undefined;
});

describe("locationCatalog shared query options after runner reads", () => {
  it("enforces authorization and fresh binding reads on refetchQueries and active invalidateQueries after a stale runner read", async () => {
    let now = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => {
      return now;
    });
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const bindingV1 = makeCatalogBinding({ countryCode: "gb" });
    harness.setBindingResult(async () => {
      return bindingV1;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });

    const bindingObserver = new QueryObserver(
      harness.queryClient,
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    const unsubBinding = bindingObserver.subscribe(() => {});
    await vi.waitFor(() => {
      expect(bindingObserver.getCurrentResult().data).toEqual(bindingV1);
    });

    const foundObserver = new QueryObserver(
      harness.queryClient,
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    const unsubFound = foundObserver.subscribe(() => {});
    await vi.waitFor(() => {
      expect(foundObserver.getCurrentResult().data).toEqual(
        parseDbRows([ROW_1]),
      );
    });

    // Advance past staleTime so the runner fetches the shared Query.
    now += SIX_MINUTES_MS + 1;
    harness.setFoundClientOptions({ pages: [[ROW_1]] });
    expect(await harness.readBinding("runner")).toEqual(bindingV1);
    expect(
      await harness.readFound("runner", { binding: bindingV1 }),
    ).toEqual(parseDbRows([ROW_1]));

    // Binding becomes unbound while found transport would return ROW_2 if
    // replayed.
    now += SIX_MINUTES_MS + 1;
    harness.setBindingResult(async () => {
      return undefined;
    });
    harness.setFoundClientOptions({ pages: [[ROW_2]] });
    await harness.queryClient.refetchQueries({ queryKey: foundKey });
    expect(foundObserver.getCurrentResult().data).toEqual([]);
    expect(harness.getFoundWebQueries()).toBe(0);

    // Revoke dataset access without a LocationReadScope event and refetch or
    // invalidate.
    harness.setBindingResult(async () => {
      return bindingV1;
    });
    const bindingCallsBeforeDenial = harness.getBindingCalls();
    harness.setAllowedDatasets([]);
    await harness.queryClient.refetchQueries({ queryKey: bindingKey });
    expect(bindingObserver.getCurrentResult().isError).toBe(true);
    expect(bindingObserver.getCurrentResult().data).toBeUndefined();
    expect(harness.queryClient.getQueryData(bindingKey)).toBeUndefined();
    expect(harness.getBindingCalls()).toBe(bindingCallsBeforeDenial);

    // Active invalidateQueries must also enforce authorization rather than
    // running the runner closure.
    harness.setAllowedDatasets([CATALOG_DATASET_1]);
    now += SIX_MINUTES_MS + 1;
    expect(await harness.readBinding("runner")).toEqual(bindingV1);
    const bindingCallsAfterRunner = harness.getBindingCalls();
    harness.setAllowedDatasets([]);
    await harness.queryClient.invalidateQueries({ queryKey: bindingKey });
    expect(bindingObserver.getCurrentResult().isError).toBe(true);
    expect(bindingObserver.getCurrentResult().data).toBeUndefined();
    expect(harness.getBindingCalls()).toBe(bindingCallsAfterRunner);

    unsubFound();
    unsubBinding();
  });
});

describe("locationCatalog mounted QueryObserver retention", () => {
  it("keeps mounted observers attached across concurrent runner reads, post-invalidation runner reads, and binding revision transitions", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const bindingV1 = makeCatalogBinding({ countryCode: "gb" });
    const bindingV2 = makeCatalogBinding({ countryCode: "us" });

    // 1. Concurrent runner read while component observer is in pre-token auth.
    const slowAuth = createDeferred<Dataset.T | undefined>();
    const slowAuthStarted = createDeferred<void>();
    CatalogReads.setDependenciesForTest({
      getDatasetById: () => {
        slowAuthStarted.resolve();
        return slowAuth.promise;
      },
    });
    harness.setBindingResult(async () => {
      return bindingV1;
    });
    const bindingObserver = new QueryObserver(
      harness.queryClient,
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    const unsubBinding = bindingObserver.subscribe(() => {});
    await slowAuthStarted.promise;

    expect(await harness.readBinding("runner")).toEqual(bindingV1);
    expect(bindingObserver.getCurrentResult().data).toEqual(bindingV1);
    expect(
      harness.queryClient.getQueryCache().find({ queryKey: bindingKey }),
    ).toBe(bindingObserver.getCurrentQuery());
    slowAuth.resolve({
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    } as Dataset.T);

    // 2. Post-invalidation runner read updates the mounted observer in place.
    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
      },
    });
    await harness.queryClient.invalidateQueries({
      queryKey: bindingKey,
      refetchType: "none",
    });
    expect(bindingObserver.getCurrentResult().data).toBeUndefined();
    harness.setBindingResult(async () => {
      return bindingV2;
    });
    expect(await harness.readBinding("runner")).toEqual(bindingV2);
    expect(bindingObserver.getCurrentResult().data).toEqual(bindingV2);

    // 3. Binding revision transition clears mounted foundObserver in place
    // without orphaning it.
    harness.setFoundClientOptions({ pages: [[ROW_1]] });
    const foundObserver = new QueryObserver(
      harness.queryClient,
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    const unsubFound = foundObserver.subscribe(() => {});
    await vi.waitFor(() => {
      expect(foundObserver.getCurrentResult().data).toEqual(
        parseDbRows([ROW_1]),
      );
    });
    const bindingV3 = makeCatalogBinding({ countryCode: "fr" });
    await harness.queryClient.invalidateQueries({
      queryKey: bindingKey,
      refetchType: "none",
    });
    expect(foundObserver.getCurrentResult().data).toBeUndefined();
    expect(
      harness.queryClient.getQueryCache().find({ queryKey: foundKey }),
    ).toBe(foundObserver.getCurrentQuery());

    harness.setBindingResult(async () => {
      return bindingV3;
    });
    harness.setFoundClientOptions({ pages: [[ROW_2]] });
    expect(await harness.readBinding("runner")).toEqual(bindingV3);
    await harness.queryClient.invalidateQueries({ queryKey: foundKey });
    await vi.waitFor(() => {
      expect(foundObserver.getCurrentResult().data).toEqual(
        parseDbRows([ROW_2]),
      );
    });
    expect(
      harness.queryClient.getQueryCache().find({ queryKey: foundKey }),
    ).toBe(foundObserver.getCurrentQuery());

    unsubFound();
    unsubBinding();
  });
});

describe("locationCatalog unobserved binding GC preservation", () => {
  it("preserves a mounted foundQuery proof, data, and offline reuse when an unobserved bindingQuery is GC evicted", async () => {
    harness = createLocationCatalogHarness({
      staleTime: SIX_MINUTES_MS,
      gcTime: 15,
    });
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const bindingV1 = makeCatalogBinding({ countryCode: "gb" });
    harness.setBindingResult(async () => {
      return bindingV1;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });

    const foundObserver = new QueryObserver(
      harness.queryClient,
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    const unsubFound = foundObserver.subscribe(() => {});
    await vi.waitFor(() => {
      expect(foundObserver.getCurrentResult().data).toEqual(
        parseDbRows([ROW_1]),
      );
    });
    QueryableRelationColumns.remember({
      datasetId: CATALOG_DATASET_1,
      columns: "all",
      staleAt: undefined,
      projectionKey: "mounted-found-projection",
    });

    // Wait for TanStack Query to garbage-collect the unobserved bindingQuery.
    await vi.waitFor(() => {
      expect(
        harness!.queryClient.getQueryCache().find({ queryKey: bindingKey }),
      ).toBeUndefined();
    });

    const foundQuery = harness.queryClient
      .getQueryCache()
      .find({ queryKey: foundKey })!;
    expect(foundObserver.getCurrentResult().status).toBe("success");
    expect(foundObserver.getCurrentResult().data).toEqual(parseDbRows([ROW_1]));
    expect(
      LocationSnapshots.hasValidObserverProof({
        queryClient: harness.queryClient,
        query: foundQuery,
        kind: "found",
        datasetId: CATALOG_DATASET_1,
      }),
    ).toBe(true);
    expect(QueryableRelationColumns.isReloadRequired(CATALOG_DATASET_1)).toBe(
      false,
    );

    // Offline runner read with the same binding reuses the warm snapshot
    // with 0 calls.
    harness.setOnline(false);
    harness.setFoundClientOptions({
      webError: new TypeError("Failed to fetch"),
    });
    expect(
      await harness.readFound("runner", { binding: bindingV1 }),
    ).toEqual(parseDbRows([ROW_1]));
    expect(harness.getFoundWebQueries()).toBe(0);

    unsubFound();
  });
});
