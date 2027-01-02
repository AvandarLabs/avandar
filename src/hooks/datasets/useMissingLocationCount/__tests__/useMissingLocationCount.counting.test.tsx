import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import {
  COLUMNS_KEY,
  DATASET_ID,
  DISTRICT_COLUMN,
  makeCollected,
  mocks,
  OTHER_COLUMN_ID,
  renderCount,
  renderCounted,
  settle,
  setUpCountTest,
  STREET_COLUMN,
  tearDownCountTest,
  waitForCollections,
  waitForSettings,
  WORKSPACE_ID,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { act, waitFor } from "@/test-utils";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpCountTest();
});

afterEach(tearDownCountTest);

describe("what useMissingLocationCount counts", () => {
  it("reads the address columns in the settings' order, for no chains", async () => {
    const { result } = renderCount();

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
    mocks.collectAddressChains.mockResolvedValue(makeCollected(10_001));

    const { result } = renderCount();

    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(10_001);
    });
  });

  it("keeps only the count, out of the cache saved to disk", async () => {
    await renderCounted();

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
    const { result } = await renderCounted();
    mocks.getColumns.mockResolvedValue([
      DISTRICT_COLUMN,
      { ...STREET_COLUMN, name: "Home address" },
    ]);

    await act(async () => {
      await harness.queryClient.invalidateQueries({ queryKey: COLUMNS_KEY });
    });
    await settle();

    expect(result.current.missingAddressCount).toBe(37);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });
});

describe("when useMissingLocationCount cannot count", () => {
  it("reads nothing for a dataset that has no location settings", async () => {
    harness.getBindingMock.mockResolvedValue(undefined);

    const { result } = renderCount();
    await waitForSettings();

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
    mocks.getColumns.mockResolvedValue(columns);

    const { result } = renderCount();
    await waitForSettings();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();
  });

  it("reports loading, and reads nothing, while columns are first read", async () => {
    const firstColumns = createDeferred<unknown[]>();
    mocks.getColumns.mockReturnValueOnce(firstColumns.promise);

    const { result } = renderCount();
    await waitForSettings();
    expect(result.current).toEqual({ missingAddressCount: 0, isLoading: true });
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();

    firstColumns.resolve([DISTRICT_COLUMN, STREET_COLUMN]);
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(37);
    });
  });

  it("hides the count, and reports loading, while columns are read again", async () => {
    const { result } = await renderCounted();
    const newColumns = createDeferred<unknown[]>();
    mocks.getColumns.mockReturnValueOnce(newColumns.promise);

    act(() => {
      void harness.queryClient.invalidateQueries({ queryKey: COLUMNS_KEY });
    });
    await settle();
    expect(result.current).toEqual({ missingAddressCount: 0, isLoading: true });

    newColumns.resolve([DISTRICT_COLUMN, STREET_COLUMN]);
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(37);
    });
  });

  it("reads nothing when the columns could not be read", async () => {
    mocks.getColumns.mockRejectedValue(new Error("unavailable"));

    const { result } = renderCount();
    await waitForSettings();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.getColumns).toHaveBeenCalledTimes(1);
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();
  });

  it("shows nothing, and does not try again, when the count fails", async () => {
    mocks.collectAddressChains.mockRejectedValue(new Error("no such header"));

    const { result } = renderCount();
    await waitForCollections(1);
    await settle();

    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);
  });

  it("hides the last count when counting again fails", async () => {
    const { result } = await renderCounted();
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
