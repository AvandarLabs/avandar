/**
 * Integration tests covering synchronous external auth/revoke cancellation
 * during dataset-only authorization (User A -> User B isolation) and unbound
 * `getFoundLocationsQuery` observer stability across fresh and stale
 * `getGeocodingBindingQuery` reads.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CATALOG_DATASET_1,
  CATALOG_USER_A,
  CATALOG_USER_B,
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
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Platform } from "$/platform/types/Platform.types";
import type { LocationCatalogHarness } from "@/clients/__tests__/locationCatalog.fixtures";

const SIX_MINUTES_MS = 6 * 60 * 1000;
const ROW_1 = makeCatalogDbRow({
  id: "c2700041-0000-4000-8000-000000000001",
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

describe("locationCatalog external auth cancellation during authorization", () => {
  it("synchronously cancels and removes authorizing queries on sign-out, revoke, and account switch so User B succeeds independently", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const bindingKey = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });

    // 1. External SIGNED_OUT while awaiting waitForPlatform cancels and removes
    // Query.
    const slowPlatform = createDeferred<Platform>();
    const slowPlatformStarted = createDeferred<void>();
    CatalogReads.setDependenciesForTest({
      waitForPlatform: () => {
        slowPlatformStarted.resolve();
        return slowPlatform.promise;
      },
    });
    const userASignOutRead = catchRejection(
      harness.queryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    );
    await slowPlatformStarted.promise;
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    expect(
      harness.queryClient.getQueryCache().find({ queryKey: bindingKey }),
    ).toBeUndefined();
    slowPlatform.resolve("web");
    await userASignOutRead;

    // 2. External account switch User A -> User B while User A awaits
    // DatasetClient.getById.
    const bindingB = makeCatalogBinding({ countryCode: "us" });
    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
    const slowAuthA = createDeferred<Dataset.T | undefined>();
    const slowAuthAStarted = createDeferred<void>();
    let authCalls = 0;
    CatalogReads.setDependenciesForTest({
      waitForPlatform: async () => {
        return "web";
      },
      getDatasetById: async ({ id }) => {
        authCalls += 1;
        if (authCalls === 1) {
          slowAuthAStarted.resolve();
          return await slowAuthA.promise;
        }
        return { id, workspaceId: CATALOG_WORKSPACE_1 } as Dataset.T;
      },
    });
    harness.setBindingResult(async () => {
      return bindingB;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });

    const userASwitchRead = catchRejection(
      harness.queryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    );
    await slowAuthAStarted.promise;

    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_B);
    expect(
      harness.queryClient.getQueryCache().find({ queryKey: bindingKey }),
    ).toBeUndefined();

    // User B immediately fetches for the same dataset before User A's promise
    // settles.
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    ).toEqual(bindingB);
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    ).toEqual(parseDbRows([ROW_1]));

    slowAuthA.resolve({
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    } as Dataset.T);
    await userASwitchRead;
    await _flushSettledHandlers();
    expect(harness.queryClient.getQueryData(bindingKey)).toEqual(bindingB);

    // 3. External LocationReadScope.revoke(datasetId) during auth cancels and
    // removes Query.
    const slowAuthRevoke = createDeferred<Dataset.T | undefined>();
    const slowAuthRevokeStarted = createDeferred<void>();
    CatalogReads.setDependenciesForTest({
      getDatasetById: () => {
        slowAuthRevokeStarted.resolve();
        return slowAuthRevoke.promise;
      },
    });
    const revokedRead = catchRejection(
      harness.queryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
      ),
    );
    await slowAuthRevokeStarted.promise;
    LocationReadScope.revoke(CATALOG_DATASET_1);
    expect(
      harness.queryClient.getQueryCache().find({ queryKey: foundKey }),
    ).toBeUndefined();
    slowAuthRevoke.resolve({
      id: CATALOG_DATASET_1,
      workspaceId: CATALOG_WORKSPACE_1,
    } as Dataset.T);
    await revokedRead;
  });
});

describe("locationCatalog unbound getFoundLocationsQuery observer stability", () => {
  it("preserves mounted foundQuery observer and cached [] across fresh online/offline and stale null -> null binding reads", async () => {
    let now = 1_700_000_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => {
      return now;
    });
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
      datasetId: CATALOG_DATASET_1,
    });
    harness.setBindingResult(async () => {
      return undefined;
    });
    harness.setFoundClientOptions({ pages: [[ROW_1]] });

    const foundObserver = new QueryObserver(
      harness.queryClient,
      CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
    );
    const unsub = foundObserver.subscribe(() => {});
    await vi.waitFor(() => {
      expect(foundObserver.getCurrentResult().status).toBe("success");
      expect(foundObserver.getCurrentResult().data).toEqual([]);
    });
    const mountedFoundQuery = harness.queryClient
      .getQueryCache()
      .find({ queryKey: foundKey });
    expect(mountedFoundQuery).toBeDefined();
    expect(harness.getBindingCalls()).toBe(1);
    expect(harness.getFoundWebQueries()).toBe(0);

    // 1. Fresh online getGeocodingBindingQuery must not wipe or orphan
    // foundObserver.
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    ).toBeNull();
    expect(harness.getBindingCalls()).toBe(1);
    expect(foundObserver.getCurrentResult().status).toBe("success");
    expect(foundObserver.getCurrentResult().data).toEqual([]);
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);
    expect(
      harness.queryClient.getQueryCache().find({ queryKey: foundKey }),
    ).toBe(mountedFoundQuery);

    // 2. Fresh offline getGeocodingBindingQuery must also keep foundObserver
    // intact.
    harness.setOnline(false);
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    ).toBeNull();
    expect(foundObserver.getCurrentResult().status).toBe("success");
    expect(foundObserver.getCurrentResult().data).toEqual([]);
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);

    // 3. Stale null -> null binding refresh must keep valid unbound
    // foundObserver intact.
    harness.setOnline(true);
    now += SIX_MINUTES_MS + 1;
    expect(
      await harness.queryClient.fetchQuery(
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      ),
    ).toBeNull();
    expect(harness.getBindingCalls()).toBe(2);
    expect(foundObserver.getCurrentResult().status).toBe("success");
    expect(foundObserver.getCurrentResult().data).toEqual([]);
    expect(harness.queryClient.getQueryData(foundKey)).toEqual([]);
    expect(
      harness.queryClient.getQueryCache().find({ queryKey: foundKey }),
    ).toBe(mountedFoundQuery);
    unsub();
  });
});
