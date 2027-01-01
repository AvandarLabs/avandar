import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { act, renderHook, waitFor } from "@/test-utils";
import { TestProviders } from "@/test-utils/TestProviders";
import { useSavedDatasetsState } from "@/views/DataExplorerApp/OpenDatasetDrawer/useSavedDatasetsState/useSavedDatasetsState";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return { datasets: [] as unknown[], deleteDataset: vi.fn() };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: () => {
          return ["DatasetClient", "getAll"];
        },
      },
      useGetAll: () => {
        return [mocks.datasets, false];
      },
      useFullDelete: () => {
        return [mocks.deleteDataset, false];
      },
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "demo" };
    },
  };
});

const DERIVED_DATASET = createPartialDoubleForTest<Dataset.T>({
  id: "dataset-1" as Dataset.Id,
  name: "Cases by week",
  sourceType: "virtual",
});
const CSV_DATASET = createPartialDoubleForTest<Dataset.T>({
  id: "dataset-2" as Dataset.Id,
  name: "Districts",
  sourceType: "csv_file",
});
const VIRTUAL_DATASET = createPartialDoubleForTest<VirtualDataset.T>({
  id: "virtual-1" as VirtualDataset.Id,
  datasetId: DERIVED_DATASET.id,
  rawSql: "SELECT 1",
});

type SavedDatasetsState = ReturnType<typeof useSavedDatasetsState>;

function _renderState(
  onOpen: Parameters<typeof useSavedDatasetsState>[0] = vi.fn(),
): { current: SavedDatasetsState } {
  const queryClient = new QueryClient();
  const { result } = renderHook(
    () => {
      return useSavedDatasetsState(onOpen);
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => {
        return (
          <QueryClientProvider client={queryClient}>
            <TestProviders>{children}</TestProviders>
          </QueryClientProvider>
        );
      },
    },
  );
  return result;
}

/** Selects a saved dataset and opens it. Returns what was opened. */
async function _open(dataset: Dataset.T): Promise<unknown> {
  const onOpen = vi.fn();
  const state = _renderState(onOpen);
  act(() => {
    state.current.setSelectedDatasetId(dataset.id);
  });
  act(() => {
    state.current.onOpenSelected();
  });
  await waitFor(() => {
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
  return onOpen.mock.calls[0]![0];
}

describe("useSavedDatasetsState", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.datasets = [DERIVED_DATASET, CSV_DATASET];
    vi.spyOn(VirtualDatasetClient, "getOne").mockResolvedValue(VIRTUAL_DATASET);
  });

  it("opens a derived dataset with both records as the person saw them", async () => {
    expect(await _open(DERIVED_DATASET)).toMatchObject({
      datasetId: DERIVED_DATASET.id,
      virtualDatasetId: VIRTUAL_DATASET.id,
      seenDataset: DERIVED_DATASET,
      seenVirtualDataset: VIRTUAL_DATASET,
    });
  });

  it("opens an uploaded dataset with its record as the person saw it", async () => {
    expect(await _open(CSV_DATASET)).toMatchObject({
      datasetId: CSV_DATASET.id,
      seenDataset: CSV_DATASET,
    });
  });

  it("deletes a dataset as the list shows it", () => {
    const state = _renderState();

    act(() => {
      state.current.onConfirmDelete(CSV_DATASET);
    });

    expect(mocks.deleteDataset).toHaveBeenCalledWith({ from: CSV_DATASET });
  });
});
