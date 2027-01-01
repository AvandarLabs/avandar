/**
 * Integration tests covering location snapshot lifecycle transitions,
 * reused-ID revision changes, concurrent races (`A -> B -> A` during page two,
 * invalidate while loading, newer empty winning over late nonempty), remove/GC,
 * retry, and reconnect recovery across both runner and component paths.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CATALOG_DATASET_1,
  CATALOG_USER_A,
  CATALOG_USER_B,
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
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type {
  CatalogEntryMode,
  LocationCatalogHarness,
} from "@/clients/__tests__/locationCatalog.fixtures";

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

const MODES: readonly CatalogEntryMode[] = ["runner", "component"];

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

describe.each(MODES)(
  "locationCatalog lifecycle transitions and races (%s)",
  (mode) => {
    it("preserves nonempty -> [] -> offline, clears rows on binding -> null, and clears on reused-ID revision change", async () => {
      harness = createLocationCatalogHarness({ staleTime: 0 });
      const bindingV1 = makeCatalogBinding({ countryCode: "gb" });
      const bindingV2 = makeCatalogBinding({ countryCode: "us" });
      harness.setBindingResult(async () => {
        return bindingV1;
      });
      harness.setFoundClientOptions({ pages: [[ROW_1]] });
      expect(await harness.readFound(mode)).toEqual(parseDbRows([ROW_1]));

      harness.setFoundClientOptions({ pages: [[]] });
      expect(await harness.readFound(mode)).toEqual([]);
      harness.setOnline(false);
      harness.setBindingResult(async () => {
        throw new TypeError("Failed to fetch");
      });
      harness.setFoundClientOptions({
        webError: new TypeError("Failed to fetch"),
      });
      expect(await harness.readFound(mode)).toEqual([]);

      harness.setOnline(true);
      harness.setBindingResult(async () => {
        return bindingV2;
      });
      harness.setFoundClientOptions({ pages: [[ROW_3]] });
      expect(await harness.readBinding(mode)).toEqual(bindingV2);
      expect(
        harness.queryClient.getQueryData(
          GeocodedAddressClient.QueryKeys.getAllByDatasetId({
            datasetId: CATALOG_DATASET_1,
          }),
        ),
      ).toBeUndefined();
      expect(await harness.readFound(mode)).toEqual(parseDbRows([ROW_3]));

      harness.setBindingResult(async () => {
        return undefined;
      });
      expect(await harness.readBinding(mode)).toBeNull();
      expect(
        harness.queryClient.getQueryData(
          GeocodedAddressClient.QueryKeys.getAllByDatasetId({
            datasetId: CATALOG_DATASET_1,
          }),
        ),
      ).toBeUndefined();
      harness.setFoundClientOptions({ pages: [[ROW_1]] });
      expect(await harness.readFound(mode)).toEqual([]);
      expect(harness.getFoundWebQueries()).toBe(0);
    });

    it("rejects A -> B -> A during page two and ensures newer empty wins over late nonempty after invalidation while loading", async () => {
      harness = createLocationCatalogHarness({ staleTime: 6 * 60 * 1000 });
      const binding = makeCatalogBinding();
      harness.setBindingResult(async () => {
        return binding;
      });

      const page2Deferred = createDeferred<unknown[]>();
      const page2Started = createDeferred<void>();
      harness.setFoundClientOptions({
        pageSize: 2,
        onPage: (lastId) => {
          if (lastId === undefined) {
            return [ROW_1, ROW_2];
          }
          page2Started.resolve();
          return page2Deferred.promise;
        },
      });
      const inFlightA = harness.readFound(mode);
      await page2Started.promise;
      LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_B);
      LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
      page2Deferred.resolve([ROW_3]);
      const rejectedA = await catchRejection(inFlightA);
      expect(rejectedA).toBeInstanceOf(Error);
      if (mode === "runner") {
        expect(rejectedA).toBeInstanceOf(LocationReadScopeError);
      }
      harness.assertNoMarkersInError(rejectedA);
      expect(
        harness.queryClient.getQueryData(
          GeocodedAddressClient.QueryKeys.getAllByDatasetId({
            datasetId: CATALOG_DATASET_1,
          }),
        ),
      ).toBeUndefined();
      // Subsequent read for User A runs fresh and never reuses cancelled A1
      // rows.
      harness.setFoundClientOptions({ pages: [[ROW_2]] });
      expect(await harness.readFound(mode)).toEqual(parseDbRows([ROW_2]));
      await harness.queryClient.invalidateQueries({
        queryKey: [GeocodedAddressClient.getClientName()],
        refetchType: "none",
      });

      const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
        datasetId: CATALOG_DATASET_1,
      });
      const slowNonempty = createDeferred<unknown[]>();
      const slowStarted = createDeferred<void>();
      harness.setFoundClientOptions({
        pageSize: 2,
        onPage: () => {
          slowStarted.resolve();
          return slowNonempty.promise;
        },
      });
      const slowRead = catchRejection(harness.readFound(mode));
      await slowStarted.promise;
      await harness.queryClient.invalidateQueries({
        queryKey: [GeocodedAddressClient.getClientName()],
        refetchType: "none",
      });
      harness.setFoundClientOptions({ pages: [[]] });
      expect(await harness.readFound(mode)).toEqual([]);
      const webQueriesAfterEmpty = harness.getFoundWebQueries();
      const foundObserver = new QueryObserver(
        harness.queryClient,
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      );
      expect(foundObserver.getCurrentResult().data).toEqual([]);

      // Late settlement of the superseded request must never clobber `[]`.
      slowNonempty.resolve([ROW_1]);
      await slowRead;
      await _flushSettledHandlers();
      expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);
      expect(foundObserver.getCurrentResult().data).toEqual([]);
      expect(harness.getFoundWebQueries()).toBe(webQueriesAfterEmpty);

      // Authoritative `[]` remains readable offline with zero extra transport
      // calls.
      harness.setOnline(false);
      harness.setFoundClientOptions({
        webError: new TypeError("Failed to fetch"),
      });
      expect(await harness.readFound(mode)).toEqual([]);
      expect(harness.getFoundWebQueries()).toBe(0);
    });

    it("protects authoritative null binding and newer in-flight reads from late obsolete failures on the same Query", async () => {
      harness = createLocationCatalogHarness({ staleTime: 6 * 60 * 1000 });
      const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId(
        { datasetId: CATALOG_DATASET_1 },
      );
      const slowBinding = createDeferred<
        ReturnType<typeof makeCatalogBinding> | undefined
      >();
      const slowBindingStarted = createDeferred<void>();
      harness.setBindingResult(() => {
        slowBindingStarted.resolve();
        return slowBinding.promise;
      });
      const obsoleteBindingRead = catchRejection(harness.readBinding(mode));
      await slowBindingStarted.promise;

      await harness.queryClient.invalidateQueries({
        queryKey: [DatasetGeocodingBindingClient.getClientName()],
        refetchType: "none",
      });
      harness.setBindingResult(async () => {
        return undefined;
      });
      expect(await harness.readBinding(mode)).toBeNull();
      const callsAfterNull = harness.getBindingCalls();
      const bindingObserver = new QueryObserver(
        harness.queryClient,
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      );
      expect(bindingObserver.getCurrentResult().data).toBeNull();

      // Late error on Request 1 must not wipe Request 2's authoritative `null`.
      slowBinding.reject(new Error("late failure from superseded request"));
      await obsoleteBindingRead;
      await _flushSettledHandlers();
      expect(harness.queryClient.getQueryData(bindingKey)).toBeNull();
      expect(bindingObserver.getCurrentResult().data).toBeNull();
      expect(harness.getBindingCalls()).toBe(callsAfterNull);

      harness.setOnline(false);
      expect(await harness.readBinding(mode)).toBeNull();
      expect(harness.getBindingCalls()).toBe(callsAfterNull);

      // Late failure on Request 1 must also not disrupt a newer in-flight
      // Request 2.
      harness.setOnline(true);
      await harness.queryClient.invalidateQueries({
        queryKey: bindingKey,
        refetchType: "none",
      });
      const req1 = createDeferred<
        ReturnType<typeof makeCatalogBinding> | undefined
      >();
      const req1Started = createDeferred<void>();
      harness.setBindingResult(() => {
        req1Started.resolve();
        return req1.promise;
      });
      const obsoleteReq1 = catchRejection(harness.readBinding(mode));
      await req1Started.promise;

      await harness.queryClient.invalidateQueries({
        queryKey: bindingKey,
        refetchType: "none",
      });
      const req2 = createDeferred<
        ReturnType<typeof makeCatalogBinding> | undefined
      >();
      const req2Started = createDeferred<void>();
      const liveBinding = makeCatalogBinding({ countryCode: "fr" });
      harness.setBindingResult(() => {
        req2Started.resolve();
        return req2.promise;
      });
      const activeReq2 = harness.readBinding(mode);
      await req2Started.promise;

      // Request 1 fails while Request 2 is still in flight on the same Query.
      req1.reject(new Error("obsolete failure during req2"));
      await obsoleteReq1;
      await _flushSettledHandlers();
      req2.resolve(liveBinding);
      expect(await activeReq2).toEqual(liveBinding);
      expect(harness.queryClient.getQueryData(bindingKey)).toEqual(liveBinding);
    });

    it("drops all snapshot state on remove and GC eviction and recovers on retry and reconnect", async () => {
      harness = createLocationCatalogHarness({
        staleTime: 6 * 60 * 1000,
        gcTime: 10,
      });
      const binding = makeCatalogBinding();
      harness.setBindingResult(async () => {
        return binding;
      });
      harness.setFoundClientOptions({ pages: [[ROW_1]] });
      expect(await harness.readFound(mode)).toEqual(parseDbRows([ROW_1]));

      // Wait for real TanStack Query GC timer to evict the inactive query.
      await vi.waitFor(() => {
        expect(
          harness!.queryClient.getQueryCache().find({
            queryKey: GeocodedAddressClient.QueryKeys.getAllByDatasetId({
              datasetId: CATALOG_DATASET_1,
            }),
          }),
        ).toBeUndefined();
      });

      // After GC eviction, no hidden second cache survives offline.
      harness.setOnline(false);
      harness.setFoundClientOptions({
        webError: new TypeError("Failed to fetch"),
      });
      await expect(harness.readFound(mode)).rejects.toThrow(
        "Failed to read found locations",
      );

      // Retry after cold failure succeeds once transport is back.
      harness.setOnline(true);
      harness.setFoundClientOptions({ pages: [[ROW_2]] });
      expect(await harness.readFound(mode)).toEqual(parseDbRows([ROW_2]));

      // Remove + reconnect invalidates prior cache and reloads cleanly.
      harness.queryClient.removeQueries({
        queryKey: [GeocodedAddressClient.getClientName()],
      });
      LocationReadScope.onReconnect();
      harness.setFoundClientOptions({ pages: [[ROW_3]] });
      expect(await harness.readFound(mode)).toEqual(parseDbRows([ROW_3]));
    });
  },
);
