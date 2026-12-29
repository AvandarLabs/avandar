/**
 * Integration tests verifying explicit `refetch()` fidelity, original
 * `fetchedAt` staleness enforcement without infinite freshness extension,
 * preservation of `status: "error"` on prior-data errors, pre-token obsolete
 * failure isolation, and direct `getFoundLocationsQuery` binding transitions.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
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
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import type { LocationCatalogHarness } from "@/clients/__tests__/locationCatalog.fixtures";

const SIX_MINUTES_MS = 6 * 60 * 1000;
const ROW_1 = makeCatalogDbRow({
  id: "c2700021-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});
const ROW_2 = makeCatalogDbRow({
  id: "c2700022-0000-4000-8000-000000000002",
  addressKey: "221b fiction lane",
});
const ROW_3 = makeCatalogDbRow({
  id: "c2700023-0000-4000-8000-000000000003",
  addressKey: "1 infinite loop",
});

let harness: LocationCatalogHarness | undefined;

afterEach(async () => {
  vi.useRealTimers();
  await harness?.cleanup();
  harness = undefined;
});

describe("locationCatalog explicit refetch, fetchedAt expiry, and error status", () => {
  it("hits the network on explicit observer.refetch() and refetchQueries() before defaultStaleTime elapses", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const bindingV1 = makeCatalogBinding({ countryCode: "gb" });
    const bindingV2 = makeCatalogBinding({ countryCode: "us" });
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
    expect(harness.getBindingCalls()).toBe(1);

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
    expect(harness.getFoundWebQueries()).toBe(1);

    // Explicit observer.refetch() on found must hit the network while fresh.
    harness.setFoundClientOptions({ pages: [[ROW_2]] });
    const foundRefetch = await foundObserver.refetch();
    expect(foundRefetch.data).toEqual(parseDbRows([ROW_2]));
    expect(harness.getFoundWebQueries()).toBe(1);

    // Explicit observer.refetch() on binding must hit the network while fresh.
    harness.setBindingResult(async () => {
      return bindingV2;
    });
    const bindingRefetch = await bindingObserver.refetch();
    expect(bindingRefetch.data).toEqual(bindingV2);
    expect(harness.getBindingCalls()).toBe(2);

    // Explicit queryClient.refetchQueries() must also bypass fresh reuse.
    const bindingV3 = makeCatalogBinding({ countryCode: "ca" });
    harness.setBindingResult(async () => {
      return bindingV3;
    });
    await harness.queryClient.refetchQueries({
      queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: CATALOG_DATASET_1,
      }),
    });
    expect(bindingObserver.getCurrentResult().data).toEqual(bindingV3);
    expect(harness.getBindingCalls()).toBe(3);

    unsubFound();
    unsubBinding();
  });

  it("does not extend snapshot freshness indefinitely past defaultStaleTime across repeated fresh hits", async () => {
    let now = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => {
      return now;
    });
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const bindingV1 = makeCatalogBinding({ countryCode: "gb" });
    const bindingV2 = makeCatalogBinding({ countryCode: "de" });
    harness.setBindingResult(async () => {
      return bindingV1;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });

    expect(await harness.readBinding("component")).toEqual(bindingV1);
    expect(await harness.readFound("component")).toEqual(parseDbRows([ROW_1]));
    expect(harness.getBindingCalls()).toBe(1);
    expect(harness.getFoundWebQueries()).toBe(1);

    // Repeated hits within 6 minutes reuse the verified snapshot.
    now += 4 * 60 * 1000;
    expect(await harness.readBinding("component")).toEqual(bindingV1);
    expect(await harness.readFound("component")).toEqual(parseDbRows([ROW_1]));
    expect(harness.getBindingCalls()).toBe(1);
    expect(harness.getFoundWebQueries()).toBe(1);

    now += 90 * 1000; // T + 5.5 minutes
    expect(await harness.readBinding("runner")).toEqual(bindingV1);
    expect(await harness.readFound("runner")).toEqual(parseDbRows([ROW_1]));
    expect(harness.getBindingCalls()).toBe(1);
    expect(harness.getFoundWebQueries()).toBe(1);

    // Crossing 6 minutes from the original fetch must hit the network.
    now += 30 * 1000 + 1; // T + 6 minutes + 1ms
    harness.setBindingResult(async () => {
      return bindingV2;
    });
    harness.setFoundClientOptions({ pages: [[ROW_2]] });
    expect(await harness.readBinding("component")).toEqual(bindingV2);
    expect(harness.getBindingCalls()).toBe(2);
    expect(await harness.readFound("component")).toEqual(parseDbRows([ROW_2]));
    expect(harness.getFoundWebQueries()).toBe(1);
  });

  it("preserves status error and clears stale data when a location query errors with prior data present", async () => {
    harness = createLocationCatalogHarness({ staleTime: 0 });
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });

    // Hydrated/prior data present on the query when an error action lands.
    harness.queryClient.setQueryData(bindingKey, makeCatalogBinding());
    harness.setBindingResult(async () => {
      throw new Error("permission denied");
    });

    const observer = new QueryObserver(
      harness.queryClient,
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    const unsub = observer.subscribe(() => {});
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      expect(observer.getCurrentResult().status).toBe("error");
    });
    const result = observer.getCurrentResult();
    expect(result.isError).toBe(true);
    expect(result.error).toBeInstanceOf(Error);
    expect(result.data).toBeUndefined();
    expect(harness.queryClient.getQueryData(bindingKey)).toBeUndefined();
    unsub();

    // Direct error dispatch on a query that still holds prior data preserves error status.
    harness.queryClient.setQueryData(foundKey, parseDbRows([ROW_1]));
    const foundQuery = harness.queryClient
      .getQueryCache()
      .find({ queryKey: foundKey })!;
    await expect(
      harness.queryClient.fetchQuery({
        queryKey: foundKey,
        staleTime: 0,
        queryFn: async () => {
          throw new Error("Failed to read found locations");
        },
      }),
    ).rejects.toThrow("Failed to read found locations");
    expect(foundQuery.state.status).toBe("error");
    expect(foundQuery.state.error).toBeInstanceOf(Error);
    expect(foundQuery.state.data).toBeUndefined();
  });

  it("does not allow a late pre-token auth or binding failure from an obsolete component read to clobber a newer authoritative snapshot", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const slowAuth = createDeferred<Dataset.T | undefined>();
    const slowAuthStarted = createDeferred<void>();
    let authCalls = 0;

    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        authCalls += 1;
        if (authCalls === 1) {
          slowAuthStarted.resolve();
          return await slowAuth.promise;
        }
        return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
      },
    });
    harness.setBindingResult(async () => {
      return makeCatalogBinding();
    });
    harness.setFoundClientOptions({ pages: [[]] });

    const obsoleteRead = catchRejection(
      harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    );
    await slowAuthStarted.promise;

    await harness.queryClient.invalidateQueries({
      queryKey: foundKey,
      refetchType: "none",
    });
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual([]);

    // Request 1's pre-token auth fails late after Request 2 published `[]`.
    slowAuth.reject(new Error("late auth failure"));
    await obsoleteRead;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);
  });
});

describe("locationCatalog component getFoundLocationsQuery direct binding transitions", () => {
  it("handles bindingV1 -> bindingV2, bindingV1 -> null, and repeated stale null -> null online and offline without self-cancelling", async () => {
    harness = createLocationCatalogHarness({ staleTime: 0 });
    const bindingV1 = makeCatalogBinding({ countryCode: "gb" });
    const bindingV2 = makeCatalogBinding({ countryCode: "us" });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });

    harness.setBindingResult(async () => {
      return bindingV1;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual(parseDbRows([ROW_1]));

    // Direct bindingV1 -> bindingV2 via getFoundLocationsQuery without reading binding first.
    harness.setBindingResult(async () => {
      return bindingV2;
    });
    harness.setFoundClientOptions({ pages: [[ROW_3]] });
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual(parseDbRows([ROW_3]));

    // Direct bindingV2 -> null via getFoundLocationsQuery without reading binding first.
    harness.setBindingResult(async () => {
      return undefined;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual([]);
    expect(harness.getFoundWebQueries()).toBe(0);

    // Repeated stale null -> null online.
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual([]);
    expect(harness.getFoundWebQueries()).toBe(0);
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);

    // Repeated stale null -> null offline (warm null binding fallback).
    harness.setOnline(false);
    harness.setBindingResult(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual([]);
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);
  });
});
