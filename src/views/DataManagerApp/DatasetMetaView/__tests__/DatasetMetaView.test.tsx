import { modals } from "@mantine/modals";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  applyEdit,
  clearDatasetViewMocks,
  datasetViewMocks,
  LOADED_DATASET,
  renderPage,
  resetDatasetViewMocks,
  saveField,
} from "@/views/DataManagerApp/DatasetMetaView/__tests__/DatasetMetaView.fixtures";
import { DatasetMetaView } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaView";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

async function _openActionsMenu(): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: "More dataset actions" }));
  return await screen.findByRole("menuitem", { name: /Delete Dataset/ });
}

describe("DatasetMetaView", () => {
  beforeEach(resetDatasetViewMocks);

  afterEach(clearDatasetViewMocks);

  it.each([
    { field: "dataset name", key: "name" },
    { field: "description", key: "description" },
  ] as const)(
    "names what the first save returned when the $field is edited twice",
    async ({ field, key }) => {
      renderPage();

      await saveField({ field, value: "First edit" });
      await saveField({ field, value: "Second edit" });

      expect(datasetViewMocks.updateDataset).toHaveBeenNthCalledWith(1, {
        from: LOADED_DATASET,
        data: { [key]: "First edit" },
      });
      expect(datasetViewMocks.updateDataset).toHaveBeenNthCalledWith(2, {
        from: applyEdit({
          from: LOADED_DATASET,
          data: { [key]: "First edit" },
        }),
        data: { [key]: "Second edit" },
      });
    },
  );

  it("deletes the dataset as the last save returned it", async () => {
    vi.spyOn(modals, "openConfirmModal").mockImplementationOnce((options) => {
      options.onConfirm?.();
      return "modal-id";
    });
    renderPage();
    await saveField({ field: "dataset name", value: "Renamed" });

    const deleteItem = await _openActionsMenu();
    await waitFor(() => {
      expect(deleteItem).toBeEnabled();
    });
    fireEvent.click(deleteItem);

    await waitFor(() => {
      expect(datasetViewMocks.fullDelete).toHaveBeenCalledWith({
        from: applyEdit({ from: LOADED_DATASET, data: { name: "Renamed" } }),
      });
    });
  });

  it("offers no delete while a save is running", async () => {
    let finishSave: (dataset: Dataset.T) => void = () => {};
    datasetViewMocks.updateDataset.mockImplementation(() => {
      return new Promise<Dataset.T>((resolve) => {
        finishSave = resolve;
      });
    });
    renderPage();
    await saveField({ field: "dataset name", value: "Renamed" });

    const deleteItem = await _openActionsMenu();
    expect(deleteItem).toBeDisabled();

    finishSave({ ...LOADED_DATASET, name: "Renamed" });
    await waitFor(() => {
      expect(deleteItem).toBeEnabled();
    });
  });

  it("keeps naming the loaded dataset after a save that failed", async () => {
    const error = new Error("TypeError: Failed to fetch");
    datasetViewMocks.updateDataset.mockRejectedValueOnce(error);
    renderPage();

    await saveField({ field: "dataset name", value: "First edit" });
    await waitFor(() => {
      expect(datasetViewMocks.notifyError).toHaveBeenCalledWith({
        title: "We could not confirm that your change was saved",
        message:
          "Reload the page to see what was saved, then make the change again if it is missing.",
      });
    });
    expect(datasetViewMocks.loggerError).toHaveBeenCalledWith(error, {
      devMsg: "Updating a dataset failed",
    });
    await saveField({ field: "dataset name", value: "Second edit" });

    expect(datasetViewMocks.updateDataset).toHaveBeenLastCalledWith({
      from: LOADED_DATASET,
      data: { name: "Second edit" },
    });
  });

  it("names the newly loaded dataset when the page loads it again", async () => {
    const { rerender } = renderPage();
    await saveField({ field: "dataset name", value: "Renamed" });
    const reloaded = { ...LOADED_DATASET, name: "Renamed by a colleague" };

    rerender(<DatasetMetaView dataset={reloaded} />);
    await screen.findByRole("button", { name: /Renamed by a colleague/ });
    await saveField({ field: "dataset name", value: "Renamed again" });

    expect(datasetViewMocks.updateDataset).toHaveBeenLastCalledWith({
      from: reloaded,
      data: { name: "Renamed again" },
    });
  });
});
