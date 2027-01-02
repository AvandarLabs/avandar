import { Menu } from "@mantine/core";
import { modals } from "@mantine/modals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SyncApplyError } from "$/RdbCrudClient/SyncApplyError";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { DataExplorerOpenDatasetMenuItems } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerOpenDatasetMenuItems/DataExplorerOpenDatasetMenuItems";
import { INITIAL_DATA_EXPLORER_STATE } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return {
    notifyError: vi.fn(),
    notifySuccess: vi.fn(),
    loggerError: vi.fn(),
    deleteLocalDatasetCopy: vi.fn(),
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return {
    notifyError: mocks.notifyError,
    notifySuccess: mocks.notifySuccess,
  };
});

vi.mock("@/utils/Logger", async (importOriginal) => {
  const { Logger } = await importOriginal<typeof import("@/utils/Logger")>();
  return { Logger: { ...Logger, error: mocks.loggerError } };
});

vi.mock("@/clients/datasets/deleteLocalDatasetCopy", () => {
  return { deleteLocalDatasetCopy: mocks.deleteLocalDatasetCopy };
});

const DATASET = createPartialDoubleForTest<Dataset.T>({
  id: "dataset-1" as Dataset.Id,
  name: "Cases by week",
});
const VIRTUAL_DATASET = createPartialDoubleForTest<VirtualDataset.T>({
  id: "virtual-1" as VirtualDataset.Id,
  datasetId: DATASET.id,
  rawSql: "SELECT 1",
});
const SAVED_VIRTUAL_DATASET = { ...VIRTUAL_DATASET, rawSql: "SELECT 2" };

/** The records after a colleague changed them. */
const RENAMED_DATASET = { ...DATASET, name: "Cases by month" };
const COLLEAGUES_VIRTUAL_DATASET = { ...VIRTUAL_DATASET, rawSql: "SELECT 9" };

/** An open dataset that a reload restored from the URL. */
const RESTORED: OpenDatasetInfo = {
  datasetId: DATASET.id,
  virtualDatasetId: VIRTUAL_DATASET.id,
  name: DATASET.name,
};
const OPENED: OpenDatasetInfo = {
  ...RESTORED,
  seenDataset: DATASET,
  seenVirtualDataset: VIRTUAL_DATASET,
};

/** The error of a save that the web server refused. */
function _makeRefusal(reason: string): SyncApplyError {
  return new SyncApplyError({
    code: "operation_refused",
    reason,
    message: "new row violates a database rule",
    operationId: "11111111-1111-4111-8111-111111111111",
    table: "datasets__virtual",
  });
}

/** Closing the menu unmounts its items, and opening it mounts new ones. */
function ReopenableMenuItems(): ReactNode {
  const [openCount, setOpenCount] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpenCount(openCount + 1);
        }}
      >
        Reopen
      </button>
      <Menu opened>
        <Menu.Dropdown>
          <DataExplorerOpenDatasetMenuItems key={openCount} />
        </Menu.Dropdown>
      </Menu>
    </>
  );
}

/** Shows the items while a saved dataset is open and its SQL was changed. */
function _renderMenuItems(openDataset: OpenDatasetInfo): void {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DataExplorerStateManager.Provider
        initialStateOverrides={{
          ...INITIAL_DATA_EXPLORER_STATE,
          rawSql: "SELECT 2",
          openDataset,
        }}
      >
        <ReopenableMenuItems />
      </DataExplorerStateManager.Provider>
    </QueryClientProvider>,
  );
}

function _getSaveItem(): HTMLElement {
  return screen.getByRole("menuitem", { name: "Save: Cases by week" });
}

async function _save(): Promise<void> {
  mocks.notifySuccess.mockClear();
  fireEvent.click(_getSaveItem());
  await waitFor(() => {
    expect(mocks.notifySuccess).toHaveBeenCalledWith("Dataset saved.");
  });
  await waitFor(() => {
    expect(_getSaveItem()).toBeEnabled();
  });
}

function _confirmDelete(): void {
  vi.spyOn(modals, "openConfirmModal").mockImplementationOnce((options) => {
    options.onConfirm?.();
    return "modal-id";
  });
  fireEvent.click(screen.getByText("Delete: Cases by week"));
}

async function _delete(): Promise<void> {
  _confirmDelete();
  await waitFor(() => {
    expect(mocks.notifySuccess).toHaveBeenCalledWith("Dataset deleted.");
  });
}

/** Waits for the message that neither claims nor denies a deletion. */
async function _expectUnavailable(): Promise<void> {
  await waitFor(() => {
    expect(mocks.notifyError).toHaveBeenCalledWith({
      title: "This dataset is no longer available",
      message:
        "It may have been deleted, or you may no longer have access to it. If you still need it, ask a workspace admin.",
    });
  });
  expect(mocks.notifySuccess).not.toHaveBeenCalled();
}

describe("DataExplorerOpenDatasetMenuItems", () => {
  const updateSpy = vi.spyOn(VirtualDatasetClient, "update");
  const getVirtualByIdSpy = vi.spyOn(VirtualDatasetClient, "getById");
  const fullDeleteSpy = vi.spyOn(DatasetClient, "fullDelete");
  const getDatasetByIdSpy = vi.spyOn(DatasetClient, "getById");

  beforeEach(() => {
    updateSpy.mockResolvedValue(SAVED_VIRTUAL_DATASET);
    getVirtualByIdSpy.mockResolvedValue(COLLEAGUES_VIRTUAL_DATASET);
    fullDeleteSpy.mockResolvedValue({ wasDeleted: true });
    getDatasetByIdSpy.mockResolvedValue(RENAMED_DATASET);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("names the query that the person opened when a colleague saved one since", async () => {
    _renderMenuItems(OPENED);
    await _save();
    expect(updateSpy).toHaveBeenCalledWith({
      from: VIRTUAL_DATASET,
      data: { rawSql: "SELECT 2" },
    });
  });

  it("names the result of the first save in the second save", async () => {
    _renderMenuItems(OPENED);
    await _save();
    await _save();
    expect(updateSpy).toHaveBeenLastCalledWith({
      from: SAVED_VIRTUAL_DATASET,
      data: { rawSql: "SELECT 2" },
    });
  });

  it("offers no second save until the first one is done", async () => {
    updateSpy.mockReturnValue(new Promise(() => {}));
    _renderMenuItems(OPENED);
    fireEvent.click(_getSaveItem());
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });
    fireEvent.click(screen.getByText("Reopen"));
    expect(_getSaveItem()).toBeDisabled();
  });

  it("says so, and saves nothing, when the dataset is no longer available", async () => {
    getVirtualByIdSpy.mockResolvedValue(undefined);
    _renderMenuItems(OPENED);
    fireEvent.click(_getSaveItem());
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: "This dataset is no longer available",
        message: "To keep your query, save it as a new dataset.",
      });
    });
    expect(updateSpy).not.toHaveBeenCalled();
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
  });

  it("deletes the dataset that the person opened when a colleague renamed it since", async () => {
    _renderMenuItems(OPENED);
    await _delete();
    expect(fullDeleteSpy).toHaveBeenCalledWith({ from: DATASET });
  });

  it("removes only the local copy when the dataset cannot be read", async () => {
    getDatasetByIdSpy.mockResolvedValue(undefined);
    _renderMenuItems(RESTORED);
    _confirmDelete();
    await _expectUnavailable();
    expect(fullDeleteSpy).not.toHaveBeenCalled();
    expect(mocks.deleteLocalDatasetCopy).toHaveBeenCalledWith(DATASET.id);
  });

  it("claims no deletion when a dataset that the person opened cannot be read", async () => {
    fullDeleteSpy.mockResolvedValue({ wasDeleted: false });
    _renderMenuItems(OPENED);
    _confirmDelete();
    await _expectUnavailable();
  });

  it("says that the outcome of a failed save is unknown, and logs the error", async () => {
    const error = new Error("TypeError: Failed to fetch");
    updateSpy.mockRejectedValue(error);
    _renderMenuItems(OPENED);
    fireEvent.click(_getSaveItem());
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: "We could not confirm that your dataset was saved",
        message: "Your query is still open. Save it again in a moment.",
      });
    });
    expect(mocks.loggerError).toHaveBeenCalledWith(error, {
      devMsg: "Saving over a dataset failed",
    });
  });

  it.each([
    ["unavailable", "To keep your query, save it as a new dataset."],
    ["deleted", "To keep your query, save it as a new dataset."],
    [
      "forbidden",
      "You do not have permission to make this change. Ask a workspace admin for access.",
    ],
  ])(
    "says that the dataset was not saved when the server refuses it as %s",
    async (reason, message) => {
      const error = _makeRefusal(reason);
      updateSpy.mockRejectedValue(error);
      _renderMenuItems(OPENED);
      fireEvent.click(_getSaveItem());

      await waitFor(() => {
        expect(mocks.notifyError).toHaveBeenCalledWith({
          title: "Your dataset was not saved",
          message,
        });
      });
      expect(mocks.loggerError).toHaveBeenCalledWith(error, {
        devMsg: "Saving over a dataset failed",
      });
    },
  );

  it("says that nothing was deleted when the dataset cannot be read before the confirmation", async () => {
    const error = new Error("TypeError: Failed to fetch");
    getDatasetByIdSpy.mockRejectedValue(error);
    const confirmSpy = vi.spyOn(modals, "openConfirmModal");
    _renderMenuItems(RESTORED);
    fireEvent.click(screen.getByText("Delete: Cases by week"));

    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: "Could not open the delete confirmation",
        message:
          "Nothing was deleted. Check your internet connection, then select Delete again.",
      });
    });
    expect(mocks.loggerError).toHaveBeenCalledWith(error, {
      devMsg: "Reading a dataset before its delete failed",
    });
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(fullDeleteSpy).not.toHaveBeenCalled();
  });

  it("says that the outcome of a failed delete is unknown, and logs the error", async () => {
    const error = new Error("TypeError: Failed to fetch");
    fullDeleteSpy.mockRejectedValue(error);
    _renderMenuItems(OPENED);
    _confirmDelete();
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith({
        title: "We could not confirm that the dataset was deleted",
        message:
          "Its data may already be gone. Check it in Data Sources, and delete it again if it is still there.",
      });
    });
    expect(mocks.loggerError).toHaveBeenCalledWith(error, {
      devMsg: "Deleting a dataset failed",
    });
  });
});
