/**
 * Integration tests covering location snapshot lifecycle transitions,
 * reused-ID revision changes, concurrent races (`A -> B -> A` during page two,
 * invalidate while loading, newer empty winning over late nonempty), remove/GC,
 * retry, and reconnect recovery across both runner and component paths.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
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
      // Subsequent read for User A runs fresh and never reuses cancelled A1 rows.
      harness.setFoundClientOptions({ pages: [[ROW_2]] });
      expect(await harness.readFound(mode)).toEqual(parseDbRows([ROW_2]));
      await harness.queryClient.invalidateQueries({
        queryKey: [GeocodedAddressClient.getClientName()],
        refetchType: "none",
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
      slowNonempty.resolve([ROW_1]);
      await slowRead;
      expect(await harness.readFound(mode)).toEqual([]);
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
