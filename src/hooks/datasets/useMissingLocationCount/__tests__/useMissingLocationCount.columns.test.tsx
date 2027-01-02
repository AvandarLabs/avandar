import { noop, where } from "@avandar/utils";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createDeferred,
  makeCatalogTestDataset,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { useLocationScopeToken } from "@/hooks/datasets/useLocationScopeToken/useLocationScopeToken";
import {
  ALL_COLUMNS,
  collectFromCachedColumns,
  COLUMNS_KEY,
  DATASET_ID,
  DISTRICT_COLUMN,
  makeCollected,
  mocks,
  OTHER_DATASET_ID,
  OUTPUT_COLUMNS,
  renderCount,
  renderCounted,
  settle,
  setUpCountTest,
  STREET_COLUMN,
  tearDownCountTest,
  waitForSettings,
  WORKSPACE_ID,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { useMissingLocationCount } from "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount";
import { act, renderHook, waitFor } from "@/test-utils";
import { createGeocodingBindingFixture } from "@/test-utils/createGeocodingBindingFixture";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { ReactNode } from "react";

/** The column list the query engine reads before it collects addresses. */
const ENGINE_COLUMNS_KEY = [
  ...COLUMNS_KEY,
  "getAll",
  where("dataset_id", "in", [DATASET_ID]),
];

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpCountTest();
});

afterEach(tearDownCountTest);

/** A page that reads something of its own again whenever access changes. */
function _PageWithItsOwnQuery({ children }: { children: ReactNode }) {
  const scopeToken = useLocationScopeToken({
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
  });
  useQuery(
    {
      queryKey: ["page", scopeToken],
      queryFn: async () => {
        return "read";
      },
    },
    harness.queryClient,
  );
  return (
    <QueryClientProvider client={harness.queryClient}>
      {children}
    </QueryClientProvider>
  );
}

describe("useMissingLocationCount while the columns are outdated", () => {
  it.each([
    [
      "the connection comes back",
      () => {
        LocationReadScope.onReconnect();
      },
    ],
    [
      "the same person signs in again",
      () => {
        LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
      },
    ],
  ])("waits for columns read again after %s", async (_change, outdate) => {
    const { result, shownCounts } = await renderCounted();
    const newColumns = createDeferred<unknown[]>();
    mocks.getColumns.mockReturnValueOnce(newColumns.promise);
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    act(outdate);
    await settle();
    expect(result.current).toEqual({ missingAddressCount: 0, isLoading: true });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);

    newColumns.resolve([
      DISTRICT_COLUMN,
      { ...STREET_COLUMN, originalName: "calle" },
      ...OUTPUT_COLUMNS,
    ]);
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    expect(shownCounts).toEqual([0, 5]);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
    expect(mocks.collectAddressChains).toHaveBeenLastCalledWith(
      expect.objectContaining({
        addressColumnOriginalNames: ["calle", "district"],
      }),
    );
  });

  it("asks for no columns until the settings show the person still has access", async () => {
    await renderCounted();
    const newSettings = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValueOnce(newSettings.promise);

    act(() => {
      LocationReadScope.onReconnect();
    });
    await settle();
    expect(mocks.getColumns).toHaveBeenCalledTimes(1);

    newSettings.resolve(createGeocodingBindingFixture());
    await waitFor(() => {
      expect(mocks.getColumns).toHaveBeenCalledTimes(2);
    });
  });

  it("reads columns again that were only marked outdated", async () => {
    const { result } = await renderCounted();

    await act(async () => {
      await harness.queryClient.invalidateQueries({
        queryKey: COLUMNS_KEY,
        refetchType: "none",
      });
    });
    await settle();

    expect(mocks.getColumns).toHaveBeenCalledTimes(2);
    expect(result.current).toEqual({
      missingAddressCount: 37,
      isLoading: false,
    });
  });

  it("asks once more for columns that could not be read when access is checked again", async () => {
    const { result } = await renderCounted();
    mocks.getColumns.mockRejectedValue(new Error("unavailable"));

    act(() => {
      LocationReadScope.onReconnect();
    });
    await settle();
    await settle();
    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.getColumns).toHaveBeenCalledTimes(2);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(1);

    mocks.getColumns.mockResolvedValue(ALL_COLUMNS);
    act(() => {
      LocationReadScope.onReconnect();
    });
    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 37,
        isLoading: false,
      });
    });
    expect(mocks.getColumns).toHaveBeenCalledTimes(3);
  });

  it("updates nothing while another part of the page renders", async () => {
    const logError = vi.spyOn(console, "error").mockImplementation(noop);
    const { result } = renderHook(
      () => {
        return useMissingLocationCount(DATASET_ID);
      },
      { wrapper: _PageWithItsOwnQuery },
    );
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(37);
    });

    // Starts a query on the page, and outdates the columns, in one render.
    act(() => {
      LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
    });
    await settle();

    expect(logError).not.toHaveBeenCalledWith(
      expect.stringContaining("Cannot update a component"),
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });
});

describe("useMissingLocationCount with columns from before the setup", () => {
  it("does not call every address missing from the query engine's old list", async () => {
    harness.queryClient.setQueryData(ENGINE_COLUMNS_KEY, [
      DISTRICT_COLUMN,
      STREET_COLUMN,
    ]);
    mocks.collectAddressChains.mockImplementation(collectFromCachedColumns);

    const { result, shownCounts } = renderCount();
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(37);
    });
    await settle();

    expect(shownCounts).toEqual([0, 37]);
    expect(mocks.getColumns).toHaveBeenCalledTimes(1);
  });

  it("reports loading while it replaces the old list", async () => {
    harness.queryClient.setQueryData(ENGINE_COLUMNS_KEY, [
      DISTRICT_COLUMN,
      STREET_COLUMN,
    ]);
    const newColumns = createDeferred<unknown[]>();
    mocks.getColumns.mockReturnValueOnce(newColumns.promise);

    const { result } = renderCount();
    await waitForSettings();
    expect(result.current).toEqual({ missingAddressCount: 0, isLoading: true });
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();

    newColumns.resolve(ALL_COLUMNS);
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(37);
    });
  });

  it("counts once when the query engine reads an expired list again", async () => {
    mocks.collectAddressChains.mockImplementation(collectFromCachedColumns);
    const { result } = await renderCounted();
    act(() => {
      harness.queryClient.setQueryData(ENGINE_COLUMNS_KEY, ALL_COLUMNS, {
        updatedAt: Date.now() - 7 * 60 * 1000,
      });
    });
    const sameColumns = createDeferred<unknown[]>();
    mocks.getColumns.mockReturnValueOnce(sameColumns.promise);

    act(() => {
      void invalidateDatasetRowQueries(harness.queryClient);
    });
    await settle();
    sameColumns.resolve(structuredClone(ALL_COLUMNS));
    await settle();
    await settle();

    expect(result.current).toEqual({
      missingAddressCount: 37,
      isLoading: false,
    });
    expect(mocks.getColumns).toHaveBeenCalledTimes(2);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it("counts nothing while columns that failed to load are read again", async () => {
    const { result } = await renderCounted();
    const { queryClient } = harness;
    mocks.getColumns.mockRejectedValueOnce(new Error("unavailable"));
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: COLUMNS_KEY });
    });
    await settle();
    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });

    const newColumns = createDeferred<unknown[]>();
    mocks.getColumns.mockReturnValueOnce(newColumns.promise);
    act(() => {
      void queryClient.refetchQueries({ queryKey: COLUMNS_KEY });
    });
    await settle();
    expect(result.current).toEqual({ missingAddressCount: 0, isLoading: true });

    newColumns.resolve(ALL_COLUMNS);
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(37);
    });
  });

  it.each(OUTPUT_COLUMNS)(
    "counts nothing, and asks only once more, while $name is missing",
    async ({ id }) => {
      const columns = ALL_COLUMNS.filter((column) => {
        return column.id !== id;
      });
      harness.queryClient.setQueryData(ENGINE_COLUMNS_KEY, columns);
      mocks.getColumns.mockResolvedValue(columns);

      const { result } = renderCount();
      await waitForSettings();
      await settle();

      expect(result.current).toEqual({
        missingAddressCount: 0,
        isLoading: false,
      });
      expect(mocks.getColumns).toHaveBeenCalledTimes(1);
      expect(mocks.collectAddressChains).not.toHaveBeenCalled();
    },
  );

  it("replaces the old list of a dataset shown after another one", async () => {
    const otherColumns = ALL_COLUMNS.map((column) => {
      return { ...column, datasetId: OTHER_DATASET_ID };
    });
    harness.getDatasetByIdMock.mockImplementation(async ({ id }) => {
      return makeCatalogTestDataset({ id, workspaceId: WORKSPACE_ID });
    });
    harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
      return createGeocodingBindingFixture({ dataset_id: datasetId });
    });
    harness.queryClient.setQueryData(
      [
        ...COLUMNS_KEY,
        "getAll",
        where("dataset_id", "in", [OTHER_DATASET_ID]),
      ],
      otherColumns.slice(0, 2),
    );
    const { result, rerender } = renderHook(useMissingLocationCount, {
      initialProps: DATASET_ID,
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <QueryClientProvider client={harness.queryClient}>
            {children}
          </QueryClientProvider>
        );
      },
    });
    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(37);
    });
    mocks.getColumns.mockResolvedValue(otherColumns);
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    rerender(OTHER_DATASET_ID);

    await waitFor(() => {
      expect(result.current.missingAddressCount).toBe(5);
    });
    expect(mocks.collectAddressChains).toHaveBeenLastCalledWith(
      expect.objectContaining({ datasetId: OTHER_DATASET_ID }),
    );
  });

  it("counts nothing when the columns cannot be read at all", async () => {
    const settings = createDeferred<DatasetGeocodingBinding.T>();
    harness.getBindingMock.mockReturnValueOnce(settings.promise);
    mocks.getColumns.mockRejectedValue(new Error("unavailable"));

    const { result } = renderCount();
    await settle();
    expect(mocks.getColumns).toHaveBeenCalledTimes(1);

    settings.resolve(createGeocodingBindingFixture());
    await waitForSettings();
    await settle();
    expect(result.current).toEqual({
      missingAddressCount: 0,
      isLoading: false,
    });
    expect(mocks.getColumns).toHaveBeenCalledTimes(2);
    expect(mocks.collectAddressChains).not.toHaveBeenCalled();
  });
});
