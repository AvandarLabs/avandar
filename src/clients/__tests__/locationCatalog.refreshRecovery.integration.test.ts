/**
 * Integration tests verifying same-user live refreshes (`SIGNED_IN`,
 * `TOKEN_REFRESHED`, and `onReconnect`) recover mounted location observers
 * after emitting the session event while leaving unobserved entries removed
 * and keeping all security, revocation, and re-entry transitions restart-free.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTwoAttemptDeferred,
  flushMacrotask,
  mountDatasetObserver,
} from "@/clients/__tests__/locationCatalog.authCancel.fixtures";
import {
  CATALOG_DATASET_1,
  CATALOG_DATASET_2,
  CATALOG_USER_A,
  CATALOG_USER_B,
  CATALOG_WORKSPACE_1,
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
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { LocationCatalogHarness } from "@/clients/__tests__/locationCatalog.fixtures";

const SIX_MINUTES_MS = 6 * 60 * 1000;
const CATALOG_DATASET_3 = "22222222-2222-4222-8222-222222222203" as Dataset.Id;
const BINDING_KEY_1 = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
  datasetId: CATALOG_DATASET_1,
});
const BINDING_KEY_2 = DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
  datasetId: CATALOG_DATASET_2,
});
const FOUND_KEY_1 = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
  datasetId: CATALOG_DATASET_1,
});
const BINDING_GB = makeCatalogBinding({ countryCode: "gb" });
const BINDING_US = makeCatalogBinding({ countryCode: "us" });
const ROW_1 = makeCatalogDbRow({
  id: "c2800001-0000-4000-8000-000000000001",
  addressKey: "10 downing st",
});
const ROW_2 = makeCatalogDbRow({
  id: "c2800002-0000-4000-8000-000000000002",
  addressKey: "221b baker st",
});

type RefreshTrigger = "SIGNED_IN" | "TOKEN_REFRESHED" | "onReconnect";

let harness: LocationCatalogHarness | undefined;

function _fireSameUserRefresh(trigger: RefreshTrigger): void {
  if (trigger === "onReconnect") {
    LocationReadScope.onReconnect();
    return;
  }
  LocationReadScope.onAuthChange(trigger, CATALOG_USER_A);
}

const NON_RESTART_TRIGGER_ACTIONS = {
  SIGNED_OUT: () => {
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
  },
  "missing-identity": () => {
    LocationReadScope.onAuthChange("USER_UPDATED", "   ");
  },
  "account-switch": () => {
    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_B);
  },
  "post-signout-same-user": () => {
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
  },
  "initial-session": () => {
    LocationReadScope.resetForTest();
    LocationReadScope.setDependenciesForTest({
      queryClient: harness!.queryClient,
    });
    LocationReadScope.onAuthChange("INITIAL_SESSION", CATALOG_USER_A);
  },
  "sync-authenticated-user": () => {
    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    LocationReadScope.syncAuthenticatedUser(CATALOG_USER_A);
  },
  "revoke-session": () => {
    LocationReadScope.revoke();
  },
  "revoke-dataset": () => {
    LocationReadScope.revoke(CATALOG_DATASET_1);
  },
  "revoke-workspace": () => {
    LocationReadScope.revokeWorkspace(CATALOG_WORKSPACE_1);
  },
} as const;

type NonRestartLocationTrigger = keyof typeof NON_RESTART_TRIGGER_ACTIONS;
const NON_RESTART_TRIGGERS = Object.keys(
  NON_RESTART_TRIGGER_ACTIONS,
) as NonRestartLocationTrigger[];

function _mountBindingAndFoundObservers(
  activeHarness: LocationCatalogHarness,
): MountedLocationObservers {
  const bindingObs = new QueryObserver(
    activeHarness.queryClient,
    CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
  );
  const foundObs = new QueryObserver(
    activeHarness.queryClient,
    CatalogReads.getFoundLocationsQuery(CATALOG_DATASET_1),
  );
  const inactiveObs = new QueryObserver(activeHarness.queryClient, {
    ...CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_3),
    enabled: false,
  });
  const unsubs = [
    bindingObs.subscribe(() => {}),
    foundObs.subscribe(() => {}),
    inactiveObs.subscribe(() => {}),
  ];
  return {
    bindingObs,
    foundObs,
    inactiveObs,
    unsubAll: () => {
      unsubs.forEach((unsub) => {
        unsub();
      });
    },
  };
}

function _recordEmitAndRefetchOrder(
  queryClient: LocationCatalogHarness["queryClient"],
) {
  const events: string[] = [];
  const unsubScope = LocationReadScope.subscribe((event) => {
    if (event.scope === "session") {
      const live = queryClient
        .getQueryCache()
        .find({ queryKey: BINDING_KEY_1 });
      events.push(
        `emit:${String(live?.state.data)}:${live?.state.fetchStatus ?? "none"}`,
      );
    }
  });
  const originalRefetch = queryClient.refetchQueries.bind(queryClient);
  const refetchSpy = vi
    .spyOn(queryClient, "refetchQueries")
    .mockImplementation((filters, options) => {
      events.push(`refetch:${JSON.stringify(filters?.queryKey)}`);
      return originalRefetch(filters, options);
    });
  return { events, refetchSpy, unsubScope };
}

function _setDatasetSnapshots(
  options: Readonly<{
    activeHarness: LocationCatalogHarness;
    dataset1Binding: DatasetGeocodingBinding.T;
    pageRow: typeof ROW_1;
    fetchedDatasetIds?: Dataset.Id[];
  }>,
): void {
  options.activeHarness.setBindingResult(async (datasetId) => {
    options.fetchedDatasetIds?.push(datasetId);
    return datasetId === CATALOG_DATASET_1
      ? options.dataset1Binding
      : makeCatalogBinding({ datasetId });
  });
  options.activeHarness.setFoundClientOptions({ pages: [[options.pageRow]] });
}

type MountedLocationObservers = Readonly<{
  bindingObs: QueryObserver<
    DatasetGeocodingBinding.T | null,
    Error,
    DatasetGeocodingBinding.T | null | undefined
  >;
  foundObs: QueryObserver<
    ReturnType<typeof parseDbRows>,
    Error,
    ReturnType<typeof parseDbRows> | undefined
  >;
  inactiveObs: QueryObserver<
    DatasetGeocodingBinding.T | null,
    Error,
    DatasetGeocodingBinding.T | null | undefined
  >;
  unsubAll: () => void;
}>;

async function _waitForBindingAndFound(
  options: Readonly<{
    observers: MountedLocationObservers;
    binding: DatasetGeocodingBinding.T;
    row: typeof ROW_1;
  }>,
): Promise<void> {
  await vi.waitFor(() => {
    expect(options.observers.bindingObs.getCurrentResult().data).toEqual(
      options.binding,
    );
    expect(options.observers.foundObs.getCurrentResult().data).toEqual(
      parseDbRows([options.row]),
    );
  });
}

async function _primeDataset1Observers(
  options: Readonly<{
    activeHarness: LocationCatalogHarness;
    fetchedDatasetIds?: Dataset.Id[];
  }>,
): Promise<MountedLocationObservers> {
  _setDatasetSnapshots({
    activeHarness: options.activeHarness,
    dataset1Binding: BINDING_GB,
    pageRow: ROW_1,
    fetchedDatasetIds: options.fetchedDatasetIds,
  });
  const observers = _mountBindingAndFoundObservers(options.activeHarness);
  await _waitForBindingAndFound({ observers, binding: BINDING_GB, row: ROW_1 });
  return observers;
}

afterEach(async () => {
  await harness?.cleanup();
  harness = undefined;
});

describe("locationCatalog same-user refresh observer recovery", () => {
  it.each(["SIGNED_IN", "TOKEN_REFRESHED", "onReconnect"] as const)(
    "recovers mounted binding and found observers on same-user %s while removing unobserved queries",
    async (trigger) => {
      harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
      const fetchedDatasetIds: Dataset.Id[] = [];
      const observers = await _primeDataset1Observers({
        activeHarness: harness,
        fetchedDatasetIds,
      });
      try {
        await harness.readBinding("runner", CATALOG_DATASET_2);
        fetchedDatasetIds.length = 0;
        _setDatasetSnapshots({
          activeHarness: harness,
          dataset1Binding: BINDING_US,
          pageRow: ROW_2,
          fetchedDatasetIds,
        });
        _fireSameUserRefresh(trigger);
        expect(observers.bindingObs.getCurrentResult().data).toBeUndefined();
        expect(observers.foundObs.getCurrentResult().data).toBeUndefined();
        expect(
          harness.queryClient.getQueryCache().find({ queryKey: BINDING_KEY_2 }),
        ).toBeUndefined();
        await _waitForBindingAndFound({
          observers,
          binding: BINDING_US,
          row: ROW_2,
        });
        expect(fetchedDatasetIds).toEqual([CATALOG_DATASET_1]);
        expect(observers.inactiveObs.getCurrentResult().data).toBeUndefined();
      } finally {
        observers.unsubAll();
      }
    },
  );

  it.each(["SIGNED_IN", "TOKEN_REFRESHED", "onReconnect"] as const)(
    "restarts an actively fetching location binding observer on same-user %s",
    async (trigger) => {
      harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
      const attempts = createTwoAttemptDeferred<
        DatasetGeocodingBinding.T | undefined
      >();
      attempts.second.resolve(BINDING_US);
      harness.setBindingResult(attempts.handler);

      const observer = new QueryObserver(
        harness.queryClient,
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      );
      const unsub = observer.subscribe(() => {});
      await attempts.startedFirst.promise;

      _fireSameUserRefresh(trigger);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().fetchStatus).toBe("idle");
        expect(observer.getCurrentResult().data).toEqual(BINDING_US);
      });

      attempts.first.resolve(BINDING_GB);
      await flushMacrotask();
      expect(observer.getCurrentResult().data).toEqual(BINDING_US);
      unsub();
    },
  );

  it("refetches binding before found observers strictly after emitting the session event", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const observers = await _primeDataset1Observers({ activeHarness: harness });
    const { events, refetchSpy, unsubScope } = _recordEmitAndRefetchOrder(
      harness.queryClient,
    );
    try {
      _setDatasetSnapshots({
        activeHarness: harness,
        dataset1Binding: BINDING_US,
        pageRow: ROW_2,
      });
      LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
      await _waitForBindingAndFound({
        observers,
        binding: BINDING_US,
        row: ROW_2,
      });
      expect(events.slice(0, 3)).toEqual([
        "emit:undefined:idle",
        `refetch:${JSON.stringify(BINDING_KEY_1)}`,
        `refetch:${JSON.stringify(FOUND_KEY_1)}`,
      ]);
      const filters = refetchSpy.mock.calls.map(([arg]) => {
        return arg;
      });
      expect(filters).toEqual([
        { queryKey: BINDING_KEY_1, exact: true, type: "active" },
        { queryKey: FOUND_KEY_1, exact: true, type: "active" },
      ]);
    } finally {
      unsubScope();
      observers.unsubAll();
    }
  });

  it.each(NON_RESTART_TRIGGERS)(
    "never auto-refetches mounted location observers on %s",
    async (trigger) => {
      harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
      harness.setBindingResult(async () => {
        return BINDING_GB;
      });
      const observer = new QueryObserver(
        harness.queryClient,
        CatalogReads.getGeocodingBindingQuery(CATALOG_DATASET_1),
      );
      const unsub = observer.subscribe(() => {});
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual(BINDING_GB);
      });
      const callsBefore = harness.getBindingCalls();

      NON_RESTART_TRIGGER_ACTIONS[trigger]();
      await flushMacrotask();

      expect(harness.getBindingCalls()).toBe(callsBefore);
      expect(observer.getCurrentResult().data).toBeUndefined();
      expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      unsub();
    },
  );

  it("idles active fetching DatasetClient observers without restart on SIGNED_OUT followed by SIGNED_IN of the same user", async () => {
    harness = createLocationCatalogHarness({ staleTime: SIX_MINUTES_MS });
    const active = createTwoAttemptDeferred<Array<{ id: string }>>();
    let calls = 0;
    const mounted = mountDatasetObserver({
      queryClient: harness.queryClient,
      workspaceId: CATALOG_WORKSPACE_1,
      queryFn: () => {
        calls += 1;
        return active.handler();
      },
    });
    await active.startedFirst.promise;

    LocationReadScope.onAuthChange("SIGNED_OUT", null);
    LocationReadScope.onAuthChange("SIGNED_IN", CATALOG_USER_A);
    await flushMacrotask();

    expect(calls).toBe(1);
    expect(mounted.observer.getCurrentResult().fetchStatus).toBe("idle");
    active.first.resolve([{ id: "late" }]);
    mounted.unsub();
  });
});
