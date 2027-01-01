/**
 * Integration tests verifying shared validated location settings and
 * found-location snapshots across runner reads, component query builders,
 * QueryObserver gating, desktop mirror reads, and persistence policy.
 */

import { prop } from "@avandar/utils";
import { dehydrate, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CATALOG_DATASET_1,
  CATALOG_DATASET_2,
  catchRejection,
  createDeferred,
  createLocationCatalogHarness,
  makeCatalogBinding,
  makeCatalogDbRow,
  parseDbRows,
} from "@/clients/__tests__/locationCatalog.fixtures";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { FICTION } from "@/clients/datasets/GeocodedAddressClient/__tests__/GeocodedAddressClient.fixtures";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { AvandarQueryClientProvider } from "@/components/providers/AvandarQueryClientProvider/AvandarQueryClientProvider";
import type { LocationCatalogHarness } from "@/clients/__tests__/locationCatalog.fixtures";
import type { DehydrateOptions } from "@tanstack/react-query";
import type { ReactElement } from "react";

const ROW_1 = makeCatalogDbRow({
  id: "c2700001-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});
const ROW_2 = makeCatalogDbRow({
  id: "c2700002-0000-4000-8000-000000000002",
  addressKey: "221b fiction lane",
});
const ROW_3 = makeCatalogDbRow({
  id: "c2700003-0000-4000-8000-000000000003",
  addressKey: "1 infinite loop",
});

let harness: LocationCatalogHarness | undefined;

afterEach(async () => {
  await harness?.cleanup();
  harness = undefined;
});

function _getProductionDehydrateOptions(): DehydrateOptions {
  const element = AvandarQueryClientProvider({
    userId: undefined,
    children: null,
  }) as ReactElement<{
    persistOptions: { dehydrateOptions: DehydrateOptions };
  }>;
  return element.props.persistOptions.dehydrateOptions;
}

describe("locationCatalog integration", () => {
  it("shares one validated settings and paged found snapshot between runner and component with exact keys", async () => {
    harness = createLocationCatalogHarness();
    const binding = makeCatalogBinding();
    harness.setBindingResult(async () => {
      return binding;
    });
    harness.setFoundClientOptions({
      pages: [[ROW_1, ROW_2], [ROW_3]],
      pageSize: 2,
    });

    const runnerBinding = await harness.readBinding("runner");
    const componentBinding = await harness.readBinding("component");
    expect(runnerBinding).toEqual(binding);
    expect(componentBinding).toBe(runnerBinding);
    expect(Object.isFrozen(runnerBinding)).toBe(true);
    expect(harness.getBindingCalls()).toBe(1);

    const runnerFound = await harness.readFound("runner", {
      binding: runnerBinding,
    });
    const componentFound = await harness.readFound("component");
    const expectedModels = parseDbRows([ROW_1, ROW_2, ROW_3]);
    expect(runnerFound).toEqual(expectedModels);
    expect(componentFound).toBe(runnerFound);
    expect(Object.isFrozen(runnerFound)).toBe(true);
    expect(harness.getFoundWebQueries()).toBe(2);

    const keys = harness.queryClient
      .getQueryCache()
      .getAll()
      .map(prop("queryKey"));
    expect(keys).toContainEqual(
      DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: CATALOG_DATASET_1,
      }),
    );
    expect(keys).toContainEqual(
      GeocodedAddressClient.QueryKeys.getAllByDatasetId({
        datasetId: CATALOG_DATASET_1,
      }),
    );
  });

  it("keeps unbound null distinct from empty found rows and makes zero found calls when unbound", async () => {
    harness = createLocationCatalogHarness();
    harness.setBindingResult(async () => {
      return undefined;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });

    const unbound = await harness.readBinding("component");
    expect(unbound).toBeNull();
    expect(await harness.readFound("component")).toEqual([]);
    expect(await harness.readFound("runner", { binding: null })).toEqual([]);
    expect(harness.getBindingCalls()).toBe(1);
    expect(harness.getFoundWebQueries()).toBe(0);
  });

  it("isolates separate datasets and excludes both location queries from production disk persistence", async () => {
    harness = createLocationCatalogHarness();
    const binding1 = makeCatalogBinding({ datasetId: CATALOG_DATASET_1 });
    const binding2 = makeCatalogBinding({
      datasetId: CATALOG_DATASET_2,
      countryCode: "us",
    });
    harness.setBindingResult(async (datasetId) => {
      return datasetId === CATALOG_DATASET_2 ? binding2 : binding1;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });

    expect(await harness.readBinding("runner", CATALOG_DATASET_1)).toEqual(
      binding1,
    );
    expect(await harness.readBinding("runner", CATALOG_DATASET_2)).toEqual(
      binding2,
    );
    expect(
      await harness.readFound("runner", { datasetId: CATALOG_DATASET_1 }),
    ).toEqual(parseDbRows([ROW_1]));

    // An ordinary non-location query still dehydrates; location queries do not.
    harness.queryClient.setQueryData(["DatasetColumnClient", "getAll"], []);
    const dehydrated = dehydrate(
      harness.queryClient,
      _getProductionDehydrateOptions(),
    );
    const persistedKeys = dehydrated.queries.map((q) => {
      return q.queryKey[0];
    });
    expect(persistedKeys).toContain("DatasetColumnClient");
    expect(persistedKeys).not.toContain("DatasetGeocodingBindingClient");
    expect(persistedKeys).not.toContain("GeocodedAddressClient");
  });

  it("rejects hydrated unowned entries on both fetchQuery and QueryObserver mount and retires observer data on invalidation", async () => {
    harness = createLocationCatalogHarness();
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const hydratedBinding = makeCatalogBinding({ countryCode: "zz" });
    const liveBinding = makeCatalogBinding({ countryCode: "gb" });
    harness.queryClient.setQueryData(bindingKey, hydratedBinding);
    harness.queryClient.setQueryData(foundKey, parseDbRows([ROW_1]));

    const deferredBinding = createDeferred<typeof liveBinding | undefined>();
    harness.setBindingResult(() => {
      return deferredBinding.promise;
    });
    harness.setFoundClientOptions({ pages: [[ROW_2]] });

    const observer = new QueryObserver(
      harness.queryClient,
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    expect(observer.getCurrentResult().data).toBeUndefined();
    const unsub = observer.subscribe(() => {});
    expect(observer.getCurrentResult().data).toBeUndefined();

    deferredBinding.resolve(liveBinding);
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(liveBinding);
    });

    // Hydrated found entry must also be bypassed and replaced with verified
    // read.
    const found = await harness.readFound("component");
    expect(found).toEqual(parseDbRows([ROW_2]));

    // Explicit writer invalidation withholds prior observer data synchronously.
    await harness.queryClient.invalidateQueries({
      queryKey: bindingKey,
      refetchType: "none",
    });
    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(harness.queryClient.getQueryData(foundKey)).toBeUndefined();
    unsub();
  });

  it("preserves same-session browser offline reuse, reads desktop mirror, and normalizes desktop SQLite errors without leaking PII", async () => {
    harness = createLocationCatalogHarness();
    const binding = makeCatalogBinding();
    harness.setBindingResult(async () => {
      return binding;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1, ROW_2], []], pageSize: 2 });

    const warmFound = await harness.readFound("component");
    expect(warmFound).toEqual(parseDbRows([ROW_1, ROW_2]));
    expect(harness.getFoundWebQueries()).toBe(2);

    // Same-session offline reuse serves verified cache with zero new web calls.
    harness.setOnline(false);
    expect(await harness.readFound("component")).toBe(warmFound);
    expect(harness.getFoundWebQueries()).toBe(2);

    // Desktop mirror reads use SQLite and never expose raw SQLite error text.
    harness.setOnline(true);
    harness.setPlatform("desktop");
    LocationReadScope.onAuthChange(
      "TOKEN_REFRESHED",
      LocationReadScope.getAuthenticatedUserId(),
    );
    harness.setFoundClientOptions({ pages: [[ROW_1]], pageSize: 2 });
    const desktopRows = await harness.readFound("runner");
    expect(desktopRows).toEqual(parseDbRows([ROW_1]));
    expect(harness.getFoundSqliteCalls()).toBe(1);
    expect(harness.getFoundWebQueries()).toBe(0);

    await harness.queryClient.invalidateQueries({
      queryKey: GeocodedAddressClient.QueryKeys.getAllByDatasetId({
        datasetId: CATALOG_DATASET_1,
      }),
      refetchType: "none",
    });
    harness.setFoundClientOptions({
      sqliteError: new Error(
        `SQLITE_CORRUPT near ${FICTION.addressText} ${FICTION.matchedLabel}`,
      ),
    });
    const thrown = await catchRejection(harness.readFound("runner"));
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe("Failed to read found locations");
    harness.assertNoMarkersInError(thrown);
  });
});
