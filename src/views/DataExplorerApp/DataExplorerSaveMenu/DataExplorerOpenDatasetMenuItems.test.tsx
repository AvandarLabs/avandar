import { Menu } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataExplorerOpenDatasetMenuItems } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerOpenDatasetMenuItems";
import { INITIAL_DATA_EXPLORER_STATE } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";

const mocks = vi.hoisted(() => {
  return { notifyError: vi.fn(), notifySuccess: vi.fn() };
});

vi.mock("@/utils/notifications/notify", () => {
  return mocks;
});

const VIRTUAL_DATASET = createPartialDoubleForTest<VirtualDataset.T>({
  id: "virtual-1" as VirtualDataset.Id,
  datasetId: "dataset-1" as Dataset.Id,
  rawSql: "SELECT 1",
});

/** Shows the items while a saved dataset is open and its SQL was changed. */
function _renderMenuItems(): void {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DataExplorerStateManager.Provider
        initialStateOverrides={{
          ...INITIAL_DATA_EXPLORER_STATE,
          rawSql: "SELECT 2",
          openDataset: {
            datasetId: VIRTUAL_DATASET.datasetId,
            virtualDatasetId: VIRTUAL_DATASET.id,
            name: "Cases by week",
          },
        }}
      >
        <Menu opened>
          <Menu.Dropdown>
            <DataExplorerOpenDatasetMenuItems />
          </Menu.Dropdown>
        </Menu>
      </DataExplorerStateManager.Provider>
    </QueryClientProvider>,
  );
}

describe("DataExplorerOpenDatasetMenuItems", () => {
  const updateSpy = vi.spyOn(VirtualDatasetClient, "update");
  const getByIdSpy = vi.spyOn(VirtualDatasetClient, "getById");

  beforeEach(() => {
    updateSpy.mockResolvedValue(VIRTUAL_DATASET);
    getByIdSpy.mockResolvedValue(VIRTUAL_DATASET);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("saves over the dataset as it is stored just before", async () => {
    _renderMenuItems();
    fireEvent.click(screen.getByText("Save: Cases by week"));
    await waitFor(() => {
      expect(mocks.notifySuccess).toHaveBeenCalledWith("Dataset saved.");
    });
    expect(getByIdSpy).toHaveBeenCalledWith({ id: VIRTUAL_DATASET.id });
    expect(updateSpy).toHaveBeenCalledWith({
      from: VIRTUAL_DATASET,
      data: { rawSql: "SELECT 2" },
    });
  });

  it("says so, and saves nothing, when the dataset was deleted", async () => {
    getByIdSpy.mockResolvedValue(undefined);
    _renderMenuItems();
    fireEvent.click(screen.getByText("Save: Cases by week"));
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: "This dataset was deleted",
        message: "To keep your query, save it as a new dataset.",
      });
    });
    expect(updateSpy).not.toHaveBeenCalled();
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
  });
});
