/**
 * Saves and deletes a dataset that was opened before a reload, or from a
 * copied link. Only the URL is left of what the person saw, so these tests
 * write it with the page's own URL sync and load a new page from its text.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@/test-utils";
import { EMPTY_EXPLORER_URL_SEARCH } from "@/views/DataExplorerApp/DataExplorerUrlState";
import {
  chooseMenuItem,
  createFakeQueryServer,
  DATASET,
  omitFromOpenDatasetParam,
  openDataset,
  openLink,
  reload,
  typeQuery,
} from "./openDatasetAfterReload.fixtures";
import type { ExplorerPage } from "./openDatasetAfterReload.fixtures";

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
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "acme" };
    },
  };
});

/** What a list hook returns while the workspace has no such records. */
const EMPTY_LIST_RESULT = [[], false, {}];

const RENAMED_DATASET = { ...DATASET, name: "Cases by month" };

async function _save(): Promise<void> {
  mocks.notifySuccess.mockClear();
  await chooseMenuItem("Save: Cases by week");
  await waitFor(() => {
    expect(mocks.notifySuccess).toHaveBeenCalledWith("Dataset saved.");
  });
}

/** Starts a delete, and returns the confirmation that it opens. */
async function _startDelete(): Promise<HTMLElement> {
  await chooseMenuItem("Delete: Cases by week");
  return await screen.findByRole("dialog", { name: "Delete dataset" });
}

let server = createFakeQueryServer();
const fullDeleteSpy = vi.spyOn(DatasetClient, "fullDelete");
const getDatasetSpy = vi.spyOn(DatasetClient, "getById");
const updateSpy = vi.spyOn(VirtualDatasetClient, "update");
const getVirtualDatasetSpy = vi.spyOn(VirtualDatasetClient, "getById");

beforeEach(() => {
  server = createFakeQueryServer();
  vi.spyOn(DatasetClient, "useGetAll").mockReturnValue(
    createPartialDoubleForTest(EMPTY_LIST_RESULT),
  );
  vi.spyOn(DatasetColumnClient, "useGetAll").mockReturnValue(
    createPartialDoubleForTest(EMPTY_LIST_RESULT),
  );
  vi.spyOn(ConceptClient, "useGetAll").mockReturnValue(
    createPartialDoubleForTest(EMPTY_LIST_RESULT),
  );
  vi.spyOn(ConceptAttributeClient, "useGetAll").mockReturnValue(
    createPartialDoubleForTest(EMPTY_LIST_RESULT),
  );
  getVirtualDatasetSpy.mockImplementation(async () => {
    return server.getStored();
  });
  updateSpy.mockImplementation(async ({ from, data }) => {
    server.save({ from, rawSql: data.rawSql! });
    return server.getStored();
  });
  getDatasetSpy.mockResolvedValue(RENAMED_DATASET);
  fullDeleteSpy.mockResolvedValue({ wasDeleted: true });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("a save after a reload", () => {
  it("keeps the query that a colleague saved since", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    await reload(page);
    server.saveAsColleague();
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft");
    expect(server.getKeptQueries()).toEqual(["SELECT colleague"]);
  });

  it("keeps nothing when nobody changed the query", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    await reload(page);
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft");
    expect(server.getKeptQueries()).toEqual([]);
  });

  it("keeps nothing when the person edits again after a second reload", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    const reloadedPage = await reload(page);
    typeQuery(reloadedPage, "SELECT draft 2");
    await reload(reloadedPage);
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft 2");
    expect(server.getKeptQueries()).toEqual([]);
  });

  it("keeps nothing when the person edits their own save after the reload", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    await _save();
    const reloadedPage = await reload(page);
    typeQuery(reloadedPage, "SELECT draft 2");
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft 2");
    expect(server.getKeptQueries()).toEqual([]);
  });

  it("keeps nothing when the person edited their own save before the reload", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    await _save();
    typeQuery(page, "SELECT draft 2");
    await reload(page);
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft 2");
    expect(server.getKeptQueries()).toEqual([]);
  });

  it("keeps the query that a colleague saved over the person's own save", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    await _save();
    await reload(page);
    server.saveAsColleague();
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft");
    expect(server.getKeptQueries()).toEqual(["SELECT colleague"]);
  });

  it("keeps a colleague's query when a failed query left none in the URL", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT broken");
    act(() => {
      page.dispatch.setActiveVizType("bar");
      page.dispatch.setLastQueryError("Parser Error");
    });
    expect(page.getSearch().sql).toBeUndefined();
    const reloadedPage = await reload(page);
    server.saveAsColleague();
    typeQuery(reloadedPage, "SELECT draft");
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft");
    expect(server.getKeptQueries()).toEqual(["SELECT colleague"]);
  });
});

describe("a save from a copied link", () => {
  it("keeps what the person who copied it saved since", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    const copiedLink = page.getSearch();
    typeQuery(page, "SELECT draft 2");
    await _save();
    page.close();
    await openLink(copiedLink);
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft");
    expect(server.getKeptQueries()).toEqual(["SELECT draft 2"]);
  });

  it("keeps nothing when nobody changed the query", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    page.close();
    const linkedPage = await openLink(page.getSearch());
    typeQuery(linkedPage, "SELECT draft 2");
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft 2");
    expect(server.getKeptQueries()).toEqual([]);
  });

  it("keeps a stored query that differs from the link when the link has no change time", async () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    page.close();
    server.saveAsColleague();
    await openLink(omitFromOpenDatasetParam(page.getSearch(), ["st", "vt"]));
    await _save();
    expect(server.getStored().rawSql).toBe("SELECT draft");
    expect(server.getKeptQueries()).toEqual(["SELECT colleague"]);
  });
});

describe("the URL of an open dataset", () => {
  it("holds the draft and not the stored query", () => {
    const page = openDataset(server.getStored());
    typeQuery(page, "SELECT draft");
    const url = JSON.stringify(page.getSearch());
    expect(url).toContain("SELECT draft");
    expect(url).not.toContain("SELECT seen");
  });

  it.each([[[]], [["vt"]], [["st", "vt"]]])(
    "is not written again by a page that loads it without %j",
    async (omittedKeys) => {
      const page = openDataset(server.getStored());
      typeQuery(page, "SELECT draft");
      page.close();
      const link = omitFromOpenDatasetParam(page.getSearch(), omittedKeys);
      const loadedPage = await openLink(link);
      await act(async () => {});
      expect(loadedPage.writtenSearches).toEqual([]);
    },
  );
});

describe("a delete after a reload", () => {
  it("shows the stored name, and deletes the record that it showed", async () => {
    await reload(openDataset(server.getStored()));
    const confirmation = await _startDelete();
    expect(confirmation).toHaveTextContent(
      "Permanently delete Cases by month?",
    );
    getDatasetSpy.mockResolvedValue({ ...DATASET, name: "Cases by year" });
    fireEvent.click(within(confirmation).getByText("Delete"));
    await waitFor(() => {
      expect(mocks.notifySuccess).toHaveBeenCalledWith("Dataset deleted.");
    });
    expect(fullDeleteSpy).toHaveBeenCalledExactlyOnceWith({
      from: RENAMED_DATASET,
    });
  });

  it("deletes nothing when the dataset cannot be read", async () => {
    getDatasetSpy.mockRejectedValue(new Error("TypeError: Failed to fetch"));
    await reload(openDataset(server.getStored()));
    await chooseMenuItem("Delete: Cases by week");
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "We could not confirm that the dataset was deleted",
        }),
      );
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fullDeleteSpy).not.toHaveBeenCalled();
    expect(mocks.deleteLocalDatasetCopy).not.toHaveBeenCalled();
  });

  it("removes only the local copy when the dataset no longer exists", async () => {
    getDatasetSpy.mockResolvedValue(undefined);
    await reload(openDataset(server.getStored()));
    const confirmation = await _startDelete();
    expect(confirmation).toHaveTextContent("Permanently delete Cases by week?");
    fireEvent.click(within(confirmation).getByText("Delete"));
    await waitFor(() => {
      expect(mocks.notifyError).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "This dataset is no longer available",
        }),
      );
    });
    expect(mocks.deleteLocalDatasetCopy).toHaveBeenCalledWith(DATASET.id);
    expect(fullDeleteSpy).not.toHaveBeenCalled();
  });
});

const OTHER_DATASET_ID = "dataset-2" as typeof DATASET.id;

/** Resets the editor, and types a new query. */
function _startNewQuery(page: ExplorerPage): void {
  act(() => {
    page.dispatch.resetState();
  });
  typeQuery(page, "SELECT unsaved");
}

/** Opens another dataset, and edits its query. */
function _openOtherDataset(page: ExplorerPage): void {
  act(() => {
    page.dispatch.setOpenDataset({
      datasetId: OTHER_DATASET_ID,
      name: "Other",
      sourceType: "virtual",
    });
  });
  typeQuery(page, "SELECT unsaved");
}

/** Starts a delete whose read of the dataset waits for `finishRead`. */
async function _startDeleteWithHeldRead(): Promise<{
  page: ExplorerPage;
  finishRead: (dataset: typeof DATASET | undefined) => Promise<HTMLElement>;
}> {
  const page = await reload(openDataset(server.getStored()));
  const read = Promise.withResolvers<typeof DATASET | undefined>();
  getDatasetSpy.mockReturnValue(read.promise);
  await chooseMenuItem("Delete: Cases by week");
  return {
    page,
    finishRead: async (dataset) => {
      read.resolve(dataset);
      return await screen.findByRole("dialog", { name: "Delete dataset" });
    },
  };
}

describe("the editor after a delete", () => {
  it.each([
    ["another dataset was opened", _openOtherDataset, OTHER_DATASET_ID],
    ["a new query was started", _startNewQuery, undefined],
  ])(
    "keeps the query when %s before the confirmation appeared",
    async (_, leaveDataset, openDatasetId) => {
      for (const storedDataset of [RENAMED_DATASET, undefined]) {
        mocks.notifySuccess.mockClear();
        mocks.notifyError.mockClear();
        const { page, finishRead } = await _startDeleteWithHeldRead();
        leaveDataset(page);
        const searchBefore = page.getSearch();
        const confirmation = await finishRead(storedDataset);
        fireEvent.click(within(confirmation).getByText("Delete"));
        await waitFor(() => {
          expect(
            mocks.notifySuccess.mock.calls.length +
              mocks.notifyError.mock.calls.length,
          ).toBe(1);
        });
        expect(page.getState().openDataset?.datasetId).toBe(openDatasetId);
        expect(page.getState().rawSql).toBe("SELECT unsaved");
        expect(page.getSearch()).toEqual(searchBefore);
        cleanup();
      }
    },
  );

  it("is empty when the deleted dataset was still open", async () => {
    const page = await reload(openDataset(server.getStored()));
    const confirmation = await _startDelete();
    fireEvent.click(within(confirmation).getByText("Delete"));
    await waitFor(() => {
      expect(page.getState().openDataset).toBeUndefined();
    });
    expect(page.getState().rawSql).toBeUndefined();
    expect(page.getSearch()).toEqual(EMPTY_EXPLORER_URL_SEARCH);
  });
});
