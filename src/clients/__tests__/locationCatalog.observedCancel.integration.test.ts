/**
 * Integration tests verifying that cancelling an in-flight read on a retained
 * observed location `Query` rejects the cancelled promise immediately instead
 * of chaining onto a synchronous superseding fetch across sign-out/sign-in,
 * dataset revocation, or cache invalidation.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  CATALOG_DATASET_1,
  CATALOG_USER_A,
  CATALOG_USER_B,
  CATALOG_WORKSPACE_1,
  createDeferred,
  createLocationCatalogHarness,
  makeCatalogBinding,
  makeCatalogDbRow,
  parseDbRows,
} from "@/clients/__tests__/locationCatalog.fixtures";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { LocationCatalogHarness } from "@/clients/__tests__/locationCatalog.fixtures";

const SIX_MINUTES_MS = 6 * 60 * 1000;
const BINDING_KEY_1 = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
  datasetId: CATALOG_DATASET_1,
});
const FOUND_KEY_1 = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
  datasetId: CATALOG_DATASET_1,
});
const BINDING_GB = makeCatalogBinding({ countryCode: "gb" });
const BINDING_US = makeCatalogBinding({ countryCode: "us" });
const ROW_1 = makeCatalogDbRow({
  id: "c2700071-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});
const ROW_2 = makeCatalogDbRow({
  id: "c2700072-0000-4000-8000-000000000002",
  addressKey: "221b fiction lane",
});

let harness: LocationCatalogHarness | undefined;

type RaceSettlement =
  | Readonly<{ outcome: "resolved"; value: unknown }>
  | Readonly<{ outcome: "rejected"; error: unknown }>
  | Readonly<{ outcome: "stalled" }>;

function _raceWithStallGuard(
  promise: Promise<unknown>,
): Promise<RaceSettlement> {
  return Promise.race<RaceSettlement>([
    promise.then(
      (value) => {
        return { outcome: "resolved", value };
      },
      (error) => {
        return { outcome: "rejected", error };
      },
    ),
    new Promise<RaceSettlement>((resolve) => {
      setTimeout(() => {
        resolve({ outcome: "stalled" });
      }, 50);
    }),
  ]);
}

afterEach(async () => {
  await harness?.cleanup();
  harness = undefined;
});

describe("locationCatalog observed-query cancellation isolation", () => {
  it("rejects in-flight User A fetchQuery instead of fulfilling with User B data across synchronous sign-out and sign-in", async () => {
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

    const userAFetch = harness.queryClient.fetchQuery(
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    await startedA.promise;

    const observer = new QueryObserver(
      harness.queryClient,
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    const unsub = observer.subscribe(() => {});
    const liveQuery = observer.getCurrentQuery();
    expect(cache.find({ queryKey: BINDING_KEY_1 })).toBe(liveQuery);

    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_B);
    const userBRead = harness.queryClient.fetchQuery(
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );

    await expect(userAFetch).rejects.toBeInstanceOf(Error);
    expect(await userBRead).toEqual(BINDING_US);
    expect(observer.getCurrentResult().data).toEqual(BINDING_US);
    expect(cache.find({ queryKey: BINDING_KEY_1 })).toBe(liveQuery);

    deferredA.resolve(BINDING_GB);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(harness.queryClient.getQueryData(BINDING_KEY_1)).toEqual(BINDING_US);
    expect(observer.getCurrentResult().data).toEqual(BINDING_US);
    unsub();
  });

  it("rejects an in-flight runner read immediately on revoke even when a synchronous refetch hangs on the observed query", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const cache = harness.queryClient.getQueryCache();
    const started1 = createDeferred<void>();
    const deferred1 = createDeferred<DatasetGeocodingBinding.T | undefined>();
    const started2 = createDeferred<void>();
    const hangingRefetch = createDeferred<
      DatasetGeocodingBinding.T | undefined
    >();
    let callCount = 0;
    harness.setBindingResult(() => {
      callCount += 1;
      if (callCount === 1) {
        started1.resolve();
        return deferred1.promise;
      }
      started2.resolve();
      return hangingRefetch.promise;
    });

    const ticket = LocationReadScope.capture({
      userId: CATALOG_USER_A,
      workspaceId: CATALOG_WORKSPACE_1,
      datasetId: CATALOG_DATASET_1,
    });
    const runnerRead = CatalogReads.readGeocodingBinding(ticket);
    await started1.promise;

    const observer = new QueryObserver(
      harness.queryClient,
      CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
    );
    const unsub = observer.subscribe(() => {});
    const liveQuery = observer.getCurrentQuery();

    LocationReadScope.revoke(CATALOG_DATASET_1);
    const invalidatePromise = harness.queryClient.invalidateQueries({
      queryKey: BINDING_KEY_1,
    });

    const settlement = await _raceWithStallGuard(runnerRead);
    expect(settlement.outcome).toBe("rejected");
    if (settlement.outcome === "rejected") {
      expect(settlement.error).toBeInstanceOf(LocationReadScopeError);
    }

    await started2.promise;
    hangingRefetch.resolve(BINDING_US);
    await invalidatePromise;
    expect(observer.getCurrentResult().data).toEqual(BINDING_US);
    expect(cache.find({ queryKey: BINDING_KEY_1 })).toBe(liveQuery);

    deferred1.resolve(BINDING_GB);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(observer.getCurrentResult().data).toEqual(BINDING_US);
    unsub();
  });

  it("rejects an in-flight observed found-location fetchQuery immediately on invalidateQueries without chaining onto a hanging refetch", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const cache = harness.queryClient.getQueryCache();
    harness.setBindingResult(async () => {
      return BINDING_GB;
    });
    expect(await harness.readBinding("runner")).toEqual(BINDING_GB);

    const foundStarted1 = createDeferred<void>();
    const foundDeferred1 = createDeferred<unknown[]>();
    const foundStarted2 = createDeferred<void>();
    const foundHanging2 = createDeferred<unknown[]>();
    let pageCalls = 0;
    harness.setFoundClientOptions({
      onPage: () => {
        pageCalls += 1;
        if (pageCalls === 1) {
          foundStarted1.resolve();
          return foundDeferred1.promise;
        }
        foundStarted2.resolve();
        return foundHanging2.promise;
      },
    });

    const foundFetch1 = harness.queryClient.fetchQuery(
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    await foundStarted1.promise;

    const foundObserver = new QueryObserver(
      harness.queryClient,
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    const unsub = foundObserver.subscribe(() => {});
    const liveFoundQuery = foundObserver.getCurrentQuery();

    const invalidatePromise = harness.queryClient.invalidateQueries({
      queryKey: FOUND_KEY_1,
    });

    const settlement = await _raceWithStallGuard(foundFetch1);
    expect(settlement.outcome).toBe("rejected");

    await foundStarted2.promise;
    foundHanging2.resolve([ROW_2]);
    await invalidatePromise;
    expect(foundObserver.getCurrentResult().data).toEqual(parseDbRows([ROW_2]));
    expect(cache.find({ queryKey: FOUND_KEY_1 })).toBe(liveFoundQuery);

    foundDeferred1.resolve([ROW_1]);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(foundObserver.getCurrentResult().data).toEqual(parseDbRows([ROW_2]));
    unsub();
  });
});
