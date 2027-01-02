import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  createDeferred,
  makeCatalogTestDataset,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { useMissingLocationCount } from "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount";
import { refreshLocatedDataset } from "@/lib/datasetLocations/refreshLocatedDataset/refreshLocatedDataset";
import { act, cleanup, renderHook, waitFor } from "@/test-utils";
import {
  createGeocodingBindingFixture,
  GEOCODING_BINDING_FIXTURE_IDS,
} from "@/test-utils/createGeocodingBindingFixture";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { signInForJobs } from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { LocationSnapshotProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { ReactNode } from "react";

const IDS = GEOCODING_BINDING_FIXTURE_IDS;
const DATASET_ID = IDS.datasetId as Dataset.Id;
const WORKSPACE_ID = IDS.workspaceId as Workspace.Id;
const OTHER_WORKSPACE_ID =
  "8a9b0c1d-2e3f-4a5b-9c6d-7e8f90a1b2c3" as Workspace.Id;
const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002" as User.Id;
const OTHER_COLUMN_ID = "4c5d6e7f-8091-4a02-8d3e-5f6071829304";
const JOB_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as BackgroundJob.Id;

const STREET_COLUMN = {
  datasetId: DATASET_ID as string,
  id: IDS.streetColumnId as string,
  name: "Street address",
  originalName: "street_address",
};
const DISTRICT_COLUMN = {
  datasetId: DATASET_ID as string,
  id: IDS.districtColumnId as string,
  name: "District",
  originalName: "district",
};

/** The ways a person can lose a dataset while its page stays open. */
const ACCESS_ENDINGS: ReadonlyArray<[string, () => void]> = [
  [
    "the person signs out offline",
    () => {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    },
  ],
  [
    "another person signs in",
    () => {
      LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    },
  ],
  [
    "access to the dataset ends",
    () => {
      LocationReadScope.revoke(DATASET_ID);
    },
  ],
  [
    "access to the workspace ends",
    () => {
      LocationReadScope.revokeWorkspace(WORKSPACE_ID);
    },
  ],
];

const { mocks } = vi.hoisted(() => {
  return {
    mocks: {
      workspaceId: "",
      columns: {
        data: undefined as unknown[] | undefined,
        isError: false,
        isFetching: false,
      },
      collectAddressChains: vi.fn(),
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: mocks.workspaceId };
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      QueryKeys: {
        getAll: () => {
          return ["DatasetColumnClient", "getAll"];
        },
      },
      useGetAll: () => {
        const { data, isError, isFetching } = mocks.columns;
        return [
          data,
          isFetching && data === undefined,
          { data, isError, isFetching },
        ];
      },
    },
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return {
    WorkspaceQuerySession: {
      collectAddressChains: mocks.collectAddressChains,
    },
  };
});

let harness: CatalogReadsTestHarness;

function _makeCollected(
  missingAddressCount: number,
): CollectAddressChainsResult {
  return {
    chains: [],
    rowCountByAddressKey: {},
    rowCount: 120,
    distinctAddressCount: 93,
    missingAddressCount,
  };
}

function _wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={harness.queryClient}>
      {children}
    </QueryClientProvider>
  );
}

/** Mounts the hook and records each different count it ever showed. */
function _renderCount() {
  const shownCounts: number[] = [];
  const view = renderHook(
    () => {
      const count = useMissingLocationCount(DATASET_ID);
      if (count.missingAddressCount !== shownCounts.at(-1)) {
        shownCounts.push(count.missingAddressCount);
      }
      return count;
    },
    { wrapper: _wrapper },
  );
  return { ...view, shownCounts };
}

/** Mounts the hook and waits until it shows the 37 addresses it counted. */
async function _renderCounted() {
  const view = _renderCount();
  await waitFor(() => {
    expect(view.result.current.missingAddressCount).toBe(37);
  });
  view.shownCounts.length = 0;
  return view;
}

/** Mounts the hook, and holds its first count until the caller answers it. */
async function _renderCounting() {
  const firstCount = createDeferred<CollectAddressChainsResult>();
  mocks.collectAddressChains.mockReturnValueOnce(firstCount.promise);
  const view = _renderCount();
  await _waitForCollections(1);
  return { ...view, firstCount };
}

async function _waitForCollections(times: number): Promise<void> {
  await waitFor(() => {
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(times);
  });
}

/** Lets everything already answered, and what it starts, reach the hook. */
async function _settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });
}

function _getSettingsState() {
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
  return harness.queryClient.getQueryState(queryKey);
}

function _getSettingsProof(): LocationSnapshotProof {
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
  const query = harness.queryClient.getQueryCache().find({ queryKey });
  const proof =
    query === undefined ? undefined : LocationSnapshots.getProof(query);
  if (proof === undefined) {
    throw new Error("Expected verified location settings");
  }
  return proof;
}

async function _waitForSettings(): Promise<void> {
  await waitFor(() => {
    expect(_getSettingsState()?.status).toBe("success");
  });
  await _settle();
}

beforeEach(() => {
  mocks.workspaceId = WORKSPACE_ID;
  mocks.columns = {
    data: [DISTRICT_COLUMN, STREET_COLUMN],
    isError: false,
    isFetching: false,
  };
  mocks.collectAddressChains.mockReset();
  mocks.collectAddressChains.mockResolvedValue(_makeCollected(37));
  harness = createCatalogReadsTestHarness();
  harness.getDatasetByIdMock.mockResolvedValue(
    makeCatalogTestDataset({ id: DATASET_ID, workspaceId: WORKSPACE_ID }),
  );
  harness.getBindingMock.mockResolvedValue(createGeocodingBindingFixture());
});

afterEach(async () => {
  cleanup();
  await teardownCatalogReadsTestHarness(harness.queryClient);
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
});

describe("what useMissingLocationCount counts", () => {
  it("reads the address columns in the settings' order, for no chains", async () => {
    const { result } = _renderCount();

    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 37,
        isLoading: false,
      });
    });
    expect(mocks.collectAddressChains.mock.calls).toEqual([
      [
        {
          workspaceId: WORKSPACE_ID,
          datasetId: DATASET_ID,
          addressColumnOriginalNames: ["street_address", "district"],
          countryName: "Perú",
          onlyMissing: true,
          limit: 0,
        },
      ],
    ]);
  });

  it("returns the full count even though no address comes back with it", async () => {
    mocks.collectAddressChains.mockResolvedValue(_makeCollected(10_001));

    const { result } = _renderCount();

    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(10_001);
    });
  });

  it("keeps only the count, out of the cache saved to disk", async () => {
    await _renderCounted();

    const answeredCounts = harness.queryClient
      .getQueryCache()
      .findAll({ queryKey: ["DatasetQueryClient", "locationCounts"] })
      .filter(({ state }) => {
        return state.data !== undefined;
      });
    expect(
      answeredCounts.map(({ meta, state }) => {
        return { data: state.data, meta };
      }),
    ).toEqual([
      { data: { missingAddressCount: 37 }, meta: { persist: false } },
    ]);
  });

  it("does not count again when a column is renamed", async () => {
    const { result, rerender } = await _renderCounted();

    mocks.columns = {
      ...mocks.columns,
      data: [DISTRICT_COLUMN, { ...STREET_COLUMN, name: "Home address" }],
    };
    rerender();
    await _settle();

    expect(result.current.missingAddressCount).toBe(37);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});

describe("when useMissingLocationCount cannot count", () => {
  it("reads nothing for a dataset that has no location settings", async () => {
    harness.getBindingMock.mockResolvedValue(undefined);

    const { result } = _renderCount();
    await _waitForSettings();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();
  });

  it.each([
    ["one address column is gone", [DISTRICT_COLUMN]],
    ["both address columns are gone", []],
    [
      "an address column came back under another ID",
      [DISTRICT_COLUMN, { ...STREET_COLUMN, id: OTHER_COLUMN_ID }],
    ],
    [
      "the columns are another dataset's",
      [DISTRICT_COLUMN, STREET_COLUMN].map((column) => {
        return { ...column, datasetId: OTHER_COLUMN_ID };
      }),
    ],
  ])("reads nothing while %s", async (_situation, columns) => {
    mocks.columns.data = columns;

    const { result } = _renderCount();
    await _waitForSettings();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();
  });

  it.each([
    ["are first loading", { data: undefined, isFetching: true }],
    ["are read again", { isFetching: true }],
  ])("reports loading, and reads nothing, while columns %s", async (_, state) => {
    mocks.columns = { ...mocks.columns, ...state };

    const { result, rerender } = _renderCount();
    await _waitForSettings();
    expect(result.current).toEqual({ missingAddressCount: 0, isLoading: true });
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();

    mocks.columns = {
      data: [DISTRICT_COLUMN, STREET_COLUMN],
      isError: false,
      isFetching: false,
    };
    rerender();
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(37);
    });
  });

  it("reads nothing when the columns could not be read", async () => {
    mocks.columns.isError = true;

    const { result } = _renderCount();
    await _waitForSettings();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();
  });

  it("shows nothing, and does not try again, when the count fails", async () => {
    mocks.collectAddressChains.mockRejectedValue(new Error("no such header"));

    const { result } = _renderCount();
    await _waitForCollections(1);
    await _settle();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });

  it("hides the last count when counting again fails", async () => {
    const { result } = await _renderCounted();
    mocks.collectAddressChains.mockRejectedValue(new Error("unavailable"));

    await act(async () => {
      await invalidateDatasetRowQueries(harness.queryClient);
    });

    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 0,
        isLoading: false,
      });
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });
});

describe("useMissingLocationCount after the dataset's rows change", () => {
  it("replaces a first count still in flight, leaving the settings alone", async () => {
    const { result, shownCounts, firstCount } = await _renderCounting();
    mocks.collectAddressChains.mockResolvedValue(_makeCollected(5));
    const settingsBefore = _getSettingsState();
    const proofBefore = _getSettingsProof();

    act(() => {
      void invalidateDatasetRowQueries(harness.queryClient);
    });
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    firstCount.resolve(_makeCollected(37));
    await _settle();

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    expect(_getSettingsState()).toEqual(settingsBefore);
    expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
    // A proof over found locations also ends when only they were outdated.
    expect(
      LocationSnapshots.isConsumptionProofCurrent({
        ...LocationSnapshots.makeConsumptionProofFromSnapshotProof(proofBefore),
        kind: "found",
      }),
    ).toBe(true);
  });

  it("hides the last count while counting again", async () => {
    const { result } = await _renderCounted();
    const recount = createDeferred<CollectAddressChainsResult>();
    mocks.collectAddressChains.mockReturnValueOnce(recount.promise);

    act(() => {
      void invalidateDatasetRowQueries(harness.queryClient);
    });
    await _waitForCollections(2);
    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 0,
        isLoading: true,
      });
    });

    recount.resolve(_makeCollected(5));
    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 5,
        isLoading: false,
      });
    });
  });

  it("shows only the current count when a finished run's refresh overtakes the first one", async () => {
    const ticket = await signInForJobs(LOCATED_USER_ID);
    vi.spyOn(LocationReadScope, "authorizeDatasetRead").mockImplementation(
      async () => {
        return LocationReadScope.capture({
          userId: LOCATED_USER_ID,
          workspaceId: WORKSPACE_ID,
          datasetId: DATASET_ID,
          platform: "web",
        });
      },
    );
    const { result, shownCounts, firstCount } = await _renderCounting();
    mocks.collectAddressChains.mockResolvedValue(_makeCollected(5));

    let refresh = Promise.resolve();
    act(() => {
      refresh = refreshLocatedDataset(harness.queryClient, {
        datasetId: DATASET_ID,
        workspaceId: WORKSPACE_ID,
        ticket,
        jobId: JOB_ID,
      });
    });
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    await refresh;
    firstCount.resolve(_makeCollected(37));
    await _settle();

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });
});

describe("useMissingLocationCount after the settings change", () => {
  it.each([
    [
      "the address columns are reordered",
      { address_column_ids: [IDS.districtColumnId, IDS.streetColumnId] },
      ["district", "street_address"],
    ],
    [
      "an output column is replaced",
      { latitude_column_id: OTHER_COLUMN_ID },
      ["street_address", "district"],
    ],
  ])(
    "ignores a count begun before %s",
    async (_change, overrides, expectedNames) => {
      const { result, shownCounts, firstCount } = await _renderCounting();
      mocks.collectAddressChains.mockResolvedValue(_makeCollected(5));
      harness.getBindingMock.mockResolvedValue(
        createGeocodingBindingFixture(overrides),
      );

      await act(async () => {
        await harness.queryClient.invalidateQueries({
          queryKey: CatalogReads.getGeocodingBindingQuery(DATASET_ID).queryKey,
        });
      });
      firstCount.resolve(_makeCollected(37));
      await waitFor(() => {
        expect(result.current.missingAddressCount).toBe(5);
      });
      await _settle();

      expect(shownCounts).toEqual([0, 5]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
      expect(mocks.collectAddressChains).toHaveBeenLastCalledWith(
        expect.objectContaining({ addressColumnOriginalNames: expectedNames }),
      );
    },
  );

  it("hides the count once the settings are gone", async () => {
    const { result } = await _renderCounted();
    harness.getBindingMock.mockResolvedValue(undefined);

    await act(async () => {
      await harness.queryClient.invalidateQueries({
        queryKey: CatalogReads.getGeocodingBindingQuery(DATASET_ID).queryKey,
      });
    });
    await _settle();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});

describe("useMissingLocationCount while mounted across access changes", () => {
  it.each(ACCESS_ENDINGS)(
    "hides a count at once when %s",
    async (_change, endAccess) => {
      const { result, shownCounts } = await _renderCounted();

      act(endAccess);

      expect(result.current.missingAddressCount).toBe(0);
      await _settle();
      expect(shownCounts).toEqual([0]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
    },
  );

  it.each(ACCESS_ENDINGS)(
    "never shows a count that answers after %s",
    async (_change, endAccess) => {
      const { shownCounts, firstCount } = await _renderCounting();

      act(endAccess);
      firstCount.resolve(_makeCollected(37));
      await _settle();

      expect(shownCounts).toEqual([0]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
    },
  );

  it("does not show one workspace's count in another", async () => {
    const { result, rerender, shownCounts } = await _renderCounted();

    mocks.workspaceId = OTHER_WORKSPACE_ID;
    rerender();
    await _settle();

    expect(result.current.missingAddressCount).toBe(0);
    expect(shownCounts).toEqual([0]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });

  it("counts again in the same person's new session, ignoring the old one's answer", async () => {
    const { result, shownCounts, firstCount } = await _renderCounting();
    mocks.collectAddressChains.mockResolvedValue(_makeCollected(5));

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
    });
    firstCount.resolve(_makeCollected(37));
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    await _settle();

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("waits for settings read after access came back before counting again", async () => {
    const { result, shownCounts } = await _renderCounted();
    const newSettings = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValueOnce(newSettings.promise);
    mocks.collectAddressChains.mockResolvedValue(_makeCollected(5));

    act(() => {
      LocationReadScope.revoke(DATASET_ID);
    });
    act(() => {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID);
    });
    await _settle();
    expect(result.current).toEqual({ missingAddressCount: 0, isLoading: true });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);

    newSettings.resolve(createGeocodingBindingFixture());
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("recovers one current count when a reconnect interrupts the first one", async () => {
    const { result, shownCounts, firstCount } = await _renderCounting();
    mocks.collectAddressChains.mockResolvedValue(_makeCollected(5));

    act(() => {
      LocationReadScope.onReconnect();
    });
    firstCount.resolve(_makeCollected(37));
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    await _settle();

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("recovers one current count when a reconnect makes the first one fail", async () => {
    const { result, shownCounts, firstCount } = await _renderCounting();
    mocks.collectAddressChains.mockResolvedValue(_makeCollected(5));

    act(() => {
      LocationReadScope.onReconnect();
    });
    firstCount.reject(new LocationReadScopeError("dataset-epoch-mismatch"));
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("stops trying when every count is interrupted", async () => {
    mocks.collectAddressChains.mockImplementation(async () => {
      throw new LocationReadScopeError("dataset-epoch-mismatch");
    });

    const { result } = _renderCount();
    await _waitForCollections(4);
    await _settle();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(4);
  });

  it("does not show a count whose settings were withdrawn as it finished", async () => {
    const { shownCounts, firstCount } = await _renderCounting();
    const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
    harness.getBindingMock.mockResolvedValue(
      createGeocodingBindingFixture({ country_code: "ec" }),
    );
    mocks.collectAddressChains.mockResolvedValue(_makeCollected(5));

    // Both happen before the page can render what either one changed.
    await act(async () => {
      firstCount.resolve(_makeCollected(37));
      void harness.queryClient.invalidateQueries({ queryKey });
      await firstCount.promise;
    });
    await waitFor(() => {
      expect(shownCounts.at(-1)).toBe(5);
    });

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenLastCalledWith(
      expect.objectContaining({ countryName: "Ecuador" }),
    );
  });
});
