import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LOCATED_USER_ID,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import {
  ALL_COLUMNS,
  collectFromFoundLocations,
  DATASET_ID,
  DISTRICT_COLUMN,
  getSettingsProof,
  getSettingsState,
  IDS,
  makeCollected,
  mocks,
  OTHER_COLUMN_ID,
  readLocations,
  renderCount,
  renderCounted,
  renderCounting,
  SETTINGS_RETIREMENTS,
  settle,
  setUpCountTest,
  tearDownCountTest,
  waitForCollections,
  WORKSPACE_ID,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { refreshLocatedDataset } from "@/lib/datasetLocations/refreshLocatedDataset/refreshLocatedDataset";
import { act, waitFor } from "@/test-utils";
import { createGeocodingBindingFixture } from "@/test-utils/createGeocodingBindingFixture";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { signInForJobs } from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const JOB_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as BackgroundJob.Id;

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpCountTest();
});

afterEach(async () => {
  await tearDownCountTest();
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
});

describe("useMissingLocationCount after the dataset's rows change", () => {
  it("replaces a first count still in flight, leaving the settings alone", async () => {
    const { result, shownCounts, firstCount } = await renderCounting();
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));
    const settingsBefore = getSettingsState();
    const proofBefore = getSettingsProof();

    act(() => {
      void invalidateDatasetRowQueries(harness.queryClient);
    });
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    firstCount.resolve(makeCollected(37));
    await settle();

    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    expect(getSettingsState()).toEqual(settingsBefore);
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
    const { result } = await renderCounted();
    const recount = createDeferred<CollectAddressChainsResult>();
    mocks.collectAddressChains.mockReturnValueOnce(recount.promise);

    act(() => {
      void invalidateDatasetRowQueries(harness.queryClient);
    });
    await waitForCollections(2);
    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 0,
        isLoading: true,
      });
    });

    recount.resolve(makeCollected(5));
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
    const { result, shownCounts, firstCount } = await renderCounting();
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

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
    firstCount.resolve(makeCollected(37));
    await settle();

    expect(shownCounts).not.toContain(37);
    expect(result.current).toEqual({
      missingAddressCount: 5,
      isLoading: false,
    });
    // At most one more for the settings read again, and one for the rows.
    expect(mocks.collectAddressChains.mock.calls.length).toBeLessThanOrEqual(3);
  });
});

describe("useMissingLocationCount after the found locations change", () => {
  /** This many found locations of the dataset. */
  function _makeFound(count: number) {
    return Array.from({ length: count }, (_, index) => {
      return makeFoundLocationForTest({
        id: `5f6a7b8c-9d0e-4f1a-8b2c-${String(index).padStart(12, "0")}` as GeocodedAddress.Id,
        datasetId: DATASET_ID,
        workspaceId: WORKSPACE_ID,
        addressKey: `made-up address ${index}`,
      });
    });
  }

  beforeEach(() => {
    harness.getFoundMock.mockResolvedValue(_makeFound(3));
    mocks.collectAddressChains.mockImplementation(async () => {
      return await collectFromFoundLocations();
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("does not repeat a count that read the newer locations itself", async () => {
    const { result } = await renderCounted();
    harness.getFoundMock.mockResolvedValue(_makeFound(10));

    await act(async () => {
      await harness.queryClient.invalidateQueries({
        queryKey: CatalogReads.getFoundLocationsQuery(DATASET_ID).queryKey,
      });
      await invalidateDatasetRowQueries(harness.queryClient);
    });
    await settle();

    expect(result.current.missingAddressCount).toBe(30);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("replaces a count on return when the locations changed meanwhile", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { unmount } = await renderCounted();
    vi.setSystemTime(Date.now() + 5 * 60 * 1000);
    await act(async () => {
      await invalidateDatasetRowQueries(harness.queryClient);
    });
    await settle();
    unmount();
    harness.getFoundMock.mockResolvedValue(_makeFound(40));
    vi.setSystemTime(Date.now() + 2 * 60 * 1000);
    await act(readLocations);

    const { result } = renderCount();
    await settle();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(3);
  });

  it("starts one count from a finished run's row step", async () => {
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
    const { result } = await renderCounted();
    harness.getFoundMock.mockResolvedValue(_makeFound(10));
    const startedByRowStep: number[] = [];
    const invalidate = harness.queryClient.invalidateQueries.bind(
      harness.queryClient,
    );
    vi.spyOn(harness.queryClient, "invalidateQueries").mockImplementation(
      async (filters, options) => {
        const countBefore = mocks.collectAddressChains.mock.calls.length;
        const invalidated = invalidate(filters, options);
        // The row step is what invalidates everything under the dataset client.
        if (
          filters?.queryKey?.length === 1 &&
          filters.queryKey[0] === "DatasetQueryClient"
        ) {
          startedByRowStep.push(
            mocks.collectAddressChains.mock.calls.length - countBefore,
          );
        }
        await invalidated;
      },
    );

    await act(async () => {
      await refreshLocatedDataset(harness.queryClient, {
        datasetId: DATASET_ID,
        workspaceId: WORKSPACE_ID,
        ticket,
        jobId: JOB_ID,
      });
    });
    await settle();

    expect(result.current.missingAddressCount).toBe(30);
    expect(startedByRowStep).toEqual([1]);
    expect(mocks.collectAddressChains.mock.calls.length).toBeLessThanOrEqual(3);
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
      const { result, shownCounts, firstCount } = await renderCounting();
      mocks.collectAddressChains.mockResolvedValue(makeCollected(5));
      harness.getBindingMock.mockResolvedValue(
        createGeocodingBindingFixture(overrides),
      );
      // The list cached until now does not have the replacement column.
      mocks.getColumns.mockResolvedValue([
        ...ALL_COLUMNS,
        { ...DISTRICT_COLUMN, id: OTHER_COLUMN_ID, originalName: "Latitude 2" },
      ]);

      await act(async () => {
        await harness.queryClient.invalidateQueries({
          queryKey: CatalogReads.getGeocodingBindingQuery(DATASET_ID).queryKey,
        });
      });
      firstCount.resolve(makeCollected(37));
      await waitFor(() => {
        expect(result.current.missingAddressCount).toBe(5);
      });
      await settle();

      expect(shownCounts).toEqual([0, 5]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
      expect(mocks.collectAddressChains).toHaveBeenLastCalledWith(
        expect.objectContaining({ addressColumnOriginalNames: expectedNames }),
      );
    },
  );

  it("hides the count once the settings are gone", async () => {
    const { result } = await renderCounted();
    harness.getBindingMock.mockResolvedValue(undefined);

    await act(async () => {
      await harness.queryClient.invalidateQueries({
        queryKey: CatalogReads.getGeocodingBindingQuery(DATASET_ID).queryKey,
      });
    });
    await settle();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});

describe("useMissingLocationCount when locations change during a count", () => {
  const changedError = new Error(
    "Location settings changed while collecting addresses",
  );

  it("counts again when the found locations were read again", async () => {
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));
    mocks.collectAddressChains.mockImplementationOnce(async () => {
      await readLocations();
      throw changedError;
    });

    const { result } = renderCount();
    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 5,
        isLoading: false,
      });
    });

    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it.each(SETTINGS_RETIREMENTS)(
    "counts again when the count fails because %s",
    async (_change, retireSettings) => {
      const { result, shownCounts, firstCount } = await renderCounting();
      mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

      act(retireSettings);
      firstCount.reject(changedError);
      await waitFor(() => {
        expect(result.current.missingAddressCount).toBe(5);
      });
      await settle();

      expect(shownCounts).toEqual([0, 5]);
      expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    },
  );

  it("stops trying when the found locations change during every count", async () => {
    mocks.collectAddressChains.mockImplementation(async () => {
      harness.queryClient.removeQueries({
        queryKey: ["GeocodedAddressClient"],
      });
      await readLocations();
      throw changedError;
    });

    const { result } = renderCount();
    await waitForCollections(4);
    await settle();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(4);
  });

  it("does not ask again once access was refused", async () => {
    mocks.collectAddressChains.mockImplementation(async () => {
      await readLocations();
      throw new WorkspaceRelationsDeniedError({
        workspaceId: WORKSPACE_ID,
        deniedDatasetIds: [DATASET_ID],
      });
    });

    renderCount();
    await waitForCollections(1);
    await settle();

    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});
