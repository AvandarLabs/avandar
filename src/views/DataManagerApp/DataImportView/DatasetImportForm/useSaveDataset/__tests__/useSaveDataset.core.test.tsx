import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@/test-utils";
import { useSaveDataset } from "../useSaveDataset";
import {
  CSV_PARAMS,
  SAVED_DATASET,
  saveDatasetWrapper,
  TEST_WORKSPACE,
} from "./useSaveDataset.fixtures";

const {
  insertCsvFileDatasetMock,
  logEventMock,
  loggerErrorMock,
  workspaceDatasetsMock,
  notifyErrorMock,
  notifySuccessMock,
  navigateMock,
  startDatasetUploadMock,
} = vi.hoisted(() => {
  return {
    insertCsvFileDatasetMock: vi.fn(),
    logEventMock: vi.fn(),
    loggerErrorMock: vi.fn(),
    workspaceDatasetsMock: vi.fn(),
    notifyErrorMock: vi.fn(),
    notifySuccessMock: vi.fn(),
    navigateMock: vi.fn(),
    startDatasetUploadMock: vi.fn(),
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: vi.fn(() => {
          return ["datasets"];
        }),
      },
      useGetAll: workspaceDatasetsMock,
      insertCsvFileDataset: insertCsvFileDatasetMock,
      insertGoogleSheetsDataset: vi.fn(),
      insertPdfFileDataset: vi.fn(),
      insertXlsxFileDataset: vi.fn(),
    },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      transcodeReviewedPdfExtraction: vi.fn(),
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      QueryKeys: {
        getAll: vi.fn(() => {
          return ["dataset-columns"];
        }),
      },
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return TEST_WORKSPACE;
    },
  };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: logEventMock } };
});

vi.mock("@/utils/Logger", () => {
  return { Logger: { error: loggerErrorMock } };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: notifyErrorMock, notifySuccess: notifySuccessMock };
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => {
      return navigateMock;
    },
  };
});

vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return {
      DatasetParquetStorageClient: {
        startDatasetUpload: startDatasetUploadMock,
      },
    };
  },
);

describe("useSaveDataset (side effects and analytics)", () => {
  beforeEach(() => {
    insertCsvFileDatasetMock.mockReset();
    insertCsvFileDatasetMock.mockResolvedValue(SAVED_DATASET);
    logEventMock.mockReset();
    loggerErrorMock.mockReset();
    navigateMock.mockReset();
    notifyErrorMock.mockReset();
    notifySuccessMock.mockReset();
    startDatasetUploadMock.mockReset();
    startDatasetUploadMock.mockResolvedValue(undefined);
    workspaceDatasetsMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("emits first-import metadata from the pre-save snapshot", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );
    await act(async () => {
      await result.current[0].async(CSV_PARAMS);
    });

    await waitFor(() => {
      expect(logEventMock).toHaveBeenCalledOnce();
      expect(logEventMock).toHaveBeenCalledWith({
        event: "dataset.imported",
        workspaceId: TEST_WORKSPACE.id,
        app: "data_sources",
        payload: {
          datasetId: SAVED_DATASET.id,
          sourceType: "csv_file",
          columnCount: CSV_PARAMS.datasetLoadResult.columns.length,
          rowCount: CSV_PARAMS.datasetLoadResult.numRows,
          isFirstInWorkspace: true,
        },
      });
    });
    expect(insertCsvFileDatasetMock).toHaveBeenCalledOnce();
  });

  it("invalidates datasets and their columns after an import", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const invalidateQueries = vi.spyOn(
      QueryClient.prototype,
      "invalidateQueries",
    );
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async(CSV_PARAMS);
    });

    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["datasets"] });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["dataset-columns"],
    });
  });

  it("marks a later import as non-first", async () => {
    workspaceDatasetsMock.mockReturnValue([[SAVED_DATASET], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );
    await act(async () => {
      await result.current[0].async(CSV_PARAMS);
    });

    await waitFor(() => {
      expect(logEventMock).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({ isFirstInWorkspace: false }),
        }),
      );
    });
  });

  it("does not block save success when the analytics snapshot is unavailable", async () => {
    workspaceDatasetsMock.mockReturnValue([undefined, false]);
    const onAfterSave = vi.fn();
    const { result } = renderHook(
      () => {
        return useSaveDataset({ onAfterSave });
      },
      { wrapper: saveDatasetWrapper },
    );
    await act(async () => {
      await result.current[0].async(CSV_PARAMS);
    });

    expect(logEventMock).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(onAfterSave).toHaveBeenCalledWith(SAVED_DATASET);
    });
  });

  it("shows a success toast naming the saved dataset", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async(CSV_PARAMS);
    });

    await waitFor(() => {
      expect(notifySuccessMock).toHaveBeenCalledWith({
        title: "Dataset saved",
        message: `Dataset "${SAVED_DATASET.name}" saved successfully`,
      });
    });
  });

  it("logs the error and shows its detail in the error toast when saving fails", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const saveError = new Error(
      "duplicate key value violates unique constraint",
    );
    insertCsvFileDatasetMock.mockRejectedValueOnce(saveError);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      result.current[0](CSV_PARAMS);
    });

    await waitFor(() => {
      expect(loggerErrorMock).toHaveBeenCalledWith(saveError, {
        devMsg: "Saving dataset failed",
        sourceType: "csv_file",
      });
      expect(notifyErrorMock).toHaveBeenCalledWith({
        title: "Error saving dataset",
        message: "An error occurred while saving the dataset",
        detail: "duplicate key value violates unique constraint",
      });
    });
    expect(notifySuccessMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("omits detail from the error toast when the failure message is blank", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const saveError = new Error("   ");
    insertCsvFileDatasetMock.mockRejectedValueOnce(saveError);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      result.current[0](CSV_PARAMS);
    });

    await waitFor(() => {
      expect(notifyErrorMock).toHaveBeenCalledWith({
        title: "Error saving dataset",
        message: "An error occurred while saving the dataset",
        detail: undefined,
      });
    });
  });

  it("catches and logs a rejected background parquet upload", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const uploadError = new Error("bucket quota exceeded");
    startDatasetUploadMock.mockRejectedValueOnce(uploadError);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async({
        ...CSV_PARAMS,
        onlineStorageAllowed: true,
      });
    });

    await waitFor(() => {
      expect(loggerErrorMock).toHaveBeenCalledWith(uploadError, {
        devMsg: "Background dataset parquet upload failed",
        datasetId: SAVED_DATASET.id,
      });
    });
  });
});
