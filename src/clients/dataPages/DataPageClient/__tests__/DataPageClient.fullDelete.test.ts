import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DataPageClient,
  dbDeleteEqMock,
  dbDeleteMock,
  dbDeleteSelectMock,
  dbDeleteSingleMock,
  dbDeleteThrowOnErrorMock,
  dbThrowOnErrorMock,
  dbUpdateMock,
  deleteDataPageMock,
  deleteSnapshotsMock,
  getDataPageByIdMock,
  operationLog,
  persistedVisibilityState,
  uploadDatasetMock,
  uuidMock,
} from "@/clients/dataPages/DataPageClient/__tests__/DataPageClient.transitions.fixtures";
import {
  CLEANUP_REVISION,
  DATA_PAGE,
  DATA_PAGE_ID,
  PREVIOUS_REVISION,
} from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionConstants";
import {
  configurePausedBroadCleanup,
  makePublishSettings,
  setUpDataPageTransitionMocks,
} from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionScenarios";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";

vi.mock(
  "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient",
  () => {
    return { DataPagePictureClient: { deleteAll: vi.fn() } };
  },
);

beforeEach(() => {
  setUpDataPageTransitionMocks();
  vi.mocked(DataPagePictureClient.deleteAll).mockReset();
  vi.mocked(DataPagePictureClient.deleteAll).mockImplementation(async () => {
    operationLog.push("clear:data-page-pictures");
  });
});

describe("DataPageClient.fullDelete", () => {
  it("does not expose raw delete mutations that bypass snapshot cleanup", () => {
    // A positive control: the CRUD stand-in really does hand these keys over,
    // so the absences below are production's `omit` list and not a gap in the
    // mock.
    expect(DataPageClient).toHaveProperty("getById");
    expect(DataPageClient).not.toHaveProperty("delete");
    expect(DataPageClient).not.toHaveProperty("bulkDelete");
    expect(DataPageClient).not.toHaveProperty("useDelete");
    expect(DataPageClient).not.toHaveProperty("useBulkDelete");
  });

  it("resumes cleanup when a lost CAS response already revoked access", async () => {
    uuidMock.mockReturnValueOnce(CLEANUP_REVISION);
    getDataPageByIdMock
      .mockResolvedValueOnce({
        ...DATA_PAGE,
        snapshotRevision: PREVIOUS_REVISION,
        visibility: "public",
      })
      .mockResolvedValueOnce({
        ...DATA_PAGE,
        snapshotRevision: PREVIOUS_REVISION,
        snapshotTransitionKind: "delete",
        snapshotTransitionPriorRevision: PREVIOUS_REVISION,
        snapshotTransitionPriorVisibility: "public",
        snapshotTransitionRevision: CLEANUP_REVISION,
        visibility: "draft",
        updatedAt: "2026-08-14T00:00:01.000Z",
      });
    dbThrowOnErrorMock.mockRejectedValueOnce(new Error("response lost"));

    await DataPageClient.fullDelete({ id: DATA_PAGE_ID });

    expect(deleteSnapshotsMock).toHaveBeenCalledTimes(2);
    expect(DataPagePictureClient.deleteAll).toHaveBeenCalledExactlyOnceWith({
      dataPageId: DATA_PAGE_ID,
      claimRevision: CLEANUP_REVISION,
    });
    expect(dbDeleteMock).toHaveBeenCalledOnce();
    expect(dbDeleteEqMock).toHaveBeenCalledWith("id", DATA_PAGE_ID);
  });

  it("claims the page before removing snapshots and pictures, then deletes the row", async () => {
    uuidMock.mockReturnValueOnce(CLEANUP_REVISION);
    getDataPageByIdMock.mockResolvedValueOnce({
      ...DATA_PAGE,
      snapshotRevision: PREVIOUS_REVISION,
      visibility: "public",
    });

    await DataPageClient.fullDelete({ id: DATA_PAGE_ID });

    expect(operationLog).toEqual([
      "update:draft",
      "clear:published",
      "clear:published-private",
      "clear:data-page-pictures",
      "delete-row",
    ]);
    expect(DataPagePictureClient.deleteAll).toHaveBeenCalledExactlyOnceWith({
      dataPageId: DATA_PAGE_ID,
      claimRevision: CLEANUP_REVISION,
    });
    expect(dbUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        snapshotTransitionRevision: CLEANUP_REVISION,
        visibility: "draft",
      }),
    );
    expect(dbDeleteSelectMock).toHaveBeenCalledWith("id");
    expect(dbDeleteSingleMock).toHaveBeenCalledOnce();
    expect(deleteDataPageMock).not.toHaveBeenCalled();
  });

  it("rejects a definite zero-row delete even when a reread would hide the row", async () => {
    uuidMock.mockReturnValueOnce(CLEANUP_REVISION);
    getDataPageByIdMock.mockResolvedValueOnce({
      ...DATA_PAGE,
      snapshotRevision: PREVIOUS_REVISION,
      visibility: "public",
    });
    persistedVisibilityState.isDataPageDeleted = true;
    const cardinalityError = Object.assign(new Error("zero rows"), {
      code: "PGRST116",
    });
    dbDeleteThrowOnErrorMock.mockRejectedValueOnce(cardinalityError);

    await expect(DataPageClient.fullDelete({ id: DATA_PAGE_ID })).rejects.toBe(
      cardinalityError,
    );
    expect(getDataPageByIdMock).toHaveBeenCalledOnce();
  });

  it("rejects a successful delete response for a different dashboard", async () => {
    uuidMock.mockReturnValueOnce(CLEANUP_REVISION);
    getDataPageByIdMock.mockResolvedValueOnce({
      ...DATA_PAGE,
      snapshotRevision: PREVIOUS_REVISION,
      visibility: "public",
    });
    dbDeleteThrowOnErrorMock.mockResolvedValueOnce({
      data: { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
    });

    await expect(
      DataPageClient.fullDelete({ id: DATA_PAGE_ID }),
    ).rejects.toThrow("Dashboard delete returned an unexpected row");
    expect(getDataPageByIdMock).toHaveBeenCalledOnce();
  });

  it("accepts a lost final-delete response when the dashboard is gone", async () => {
    uuidMock.mockReturnValueOnce(CLEANUP_REVISION);
    getDataPageByIdMock.mockResolvedValueOnce({
      ...DATA_PAGE,
      snapshotRevision: PREVIOUS_REVISION,
      visibility: "public",
    });
    dbDeleteThrowOnErrorMock.mockImplementationOnce(async () => {
      operationLog.push("delete-row");
      persistedVisibilityState.isDataPageDeleted = true;
      throw new Error("response lost");
    });

    await expect(
      DataPageClient.fullDelete({ id: DATA_PAGE_ID }),
    ).resolves.toBeUndefined();
    expect(getDataPageByIdMock).toHaveBeenCalledTimes(2);
  });

  it("leaves an inaccessible draft row when snapshot cleanup fails", async () => {
    uuidMock.mockReturnValueOnce(CLEANUP_REVISION);
    deleteSnapshotsMock.mockRejectedValueOnce(new Error("cleanup failed"));

    await expect(
      DataPageClient.fullDelete({ id: DATA_PAGE_ID }),
    ).rejects.toThrow("cleanup failed");

    expect(dbDeleteMock).not.toHaveBeenCalled();
    expect(persistedVisibilityState.current).toBe("draft");
    expect(persistedVisibilityState.snapshotRevision).toBeUndefined();
    expect(persistedVisibilityState.snapshotTransitionRevision).toBe(
      CLEANUP_REVISION,
    );

    getDataPageByIdMock.mockResolvedValueOnce({
      ...DATA_PAGE,
      snapshotTransitionKind: "delete",
      snapshotTransitionPriorVisibility: "draft",
      snapshotTransitionRevision: CLEANUP_REVISION,
      visibility: "draft",
      updatedAt: persistedVisibilityState.updatedAt,
    });
    await DataPageClient.fullDelete({ id: DATA_PAGE_ID });
    expect(dbDeleteMock).toHaveBeenCalledOnce();
  });

  it("keeps the claimed row for a retry when removing its pictures fails", async () => {
    uuidMock.mockReturnValueOnce(CLEANUP_REVISION);
    const error = new Error("Picture cleanup failed");
    vi.mocked(DataPagePictureClient.deleteAll).mockRejectedValueOnce(error);

    await expect(DataPageClient.fullDelete({ id: DATA_PAGE_ID })).rejects.toBe(
      error,
    );
    expect(dbDeleteMock).not.toHaveBeenCalled();
    expect(persistedVisibilityState.snapshotTransitionKind).toBe("delete");
    expect(persistedVisibilityState.snapshotTransitionRevision).toBe(
      CLEANUP_REVISION,
    );

    await DataPageClient.fullDelete({ id: DATA_PAGE_ID });

    expect(DataPagePictureClient.deleteAll).toHaveBeenCalledTimes(2);
    expect(uuidMock).toHaveBeenCalledOnce();
    expect(dbDeleteMock).toHaveBeenCalledOnce();
  });

  it("blocks a cross-device publication throughout broad cleanup", async () => {
    const { releaseCleanup } = configurePausedBroadCleanup();

    const deletePromise = DataPageClient.fullDelete({ id: DATA_PAGE_ID });
    await vi.waitFor(() => {
      expect(deleteSnapshotsMock).toHaveBeenCalledTimes(1);
    });

    const publishPromise = DataPageClient.publishDataPage({
      dataPageId: DATA_PAGE_ID,
      visibility: "public",
      publishSettings: {
        settings: makePublishSettings(),
        expectedUpdatedAt: undefined,
      },
    });
    await vi.waitFor(() => {
      expect(deleteSnapshotsMock).toHaveBeenCalledTimes(2);
    });
    expect(uploadDatasetMock).not.toHaveBeenCalled();

    releaseCleanup();
    await expect(publishPromise).rejects.toThrow("Expected data page");
    await deletePromise;
    expect(dbDeleteMock).toHaveBeenCalled();
  });
});
