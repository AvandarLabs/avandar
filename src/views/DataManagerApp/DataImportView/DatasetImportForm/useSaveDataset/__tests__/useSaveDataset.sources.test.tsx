import { prop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { useSaveDataset } from "../useSaveDataset";
import {
  createDuckDbColumn,
  createPdfLoadResult,
  createPdfParams,
  GOOGLE_SHEETS_PARAMS,
  SAVED_DATASET,
  saveDatasetWrapper,
  TEST_WORKSPACE,
} from "./useSaveDataset.fixtures";

const {
  insertGoogleSheetsDatasetMock,
  insertPdfFileDatasetMock,
  transcodeReviewedPdfExtractionMock,
  workspaceDatasetsMock,
  navigateMock,
} = vi.hoisted(() => {
  return {
    insertGoogleSheetsDatasetMock: vi.fn(),
    insertPdfFileDatasetMock: vi.fn(),
    transcodeReviewedPdfExtractionMock: vi.fn(),
    workspaceDatasetsMock: vi.fn(),
    navigateMock: vi.fn(),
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
      insertCsvFileDataset: vi.fn(),
      insertGoogleSheetsDataset: insertGoogleSheetsDatasetMock,
      insertPdfFileDataset: insertPdfFileDatasetMock,
      insertXlsxFileDataset: vi.fn(),
    },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      transcodeReviewedPdfExtraction: transcodeReviewedPdfExtractionMock,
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
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn(), notifySuccess: vi.fn() };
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

vi.mock("@lingui/react/macro", () => {
  return {
    useLingui: () => {
      return {
        _: () => {
          return "";
        },
      };
    },
  };
});

vi.mock("@lingui/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@lingui/react")>();
  return {
    ...actual,
    useLingui: () => {
      return {
        _: () => {
          return "";
        },
      };
    },
  };
});

vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return { DatasetParquetStorageClient: { startDatasetUpload: vi.fn() } };
  },
);

describe("useSaveDataset (Google Sheets and PDF sources)", () => {
  beforeEach(() => {
    insertGoogleSheetsDatasetMock.mockReset();
    insertGoogleSheetsDatasetMock.mockResolvedValue(SAVED_DATASET);
    insertPdfFileDatasetMock.mockReset();
    insertPdfFileDatasetMock.mockResolvedValue(SAVED_DATASET);
    transcodeReviewedPdfExtractionMock.mockReset();
    transcodeReviewedPdfExtractionMock.mockResolvedValue({
      columns: [createDuckDbColumn("subject"), createDuckDbColumn("value")],
    });
    navigateMock.mockReset();
    workspaceDatasetsMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stores the chosen tab on a Google Sheets import", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async(GOOGLE_SHEETS_PARAMS);
    });

    expect(insertGoogleSheetsDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sheetName: "Kenya",
        googleDocumentId: GOOGLE_SHEETS_PARAMS.googleDocumentId,
        googleAccountId: GOOGLE_SHEETS_PARAMS.googleAccountId,
      }),
    );
  });

  it("stores the tab that was read, not one selected but not applied", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async({
        ...GOOGLE_SHEETS_PARAMS,
        // Selected "Colombia"; the load result still holds the parsed "Kenya".
        parseOptions: {
          type: "google_sheets",
          sheetName: "Colombia",
          sheetId: 1,
        },
      });
    });

    expect(insertGoogleSheetsDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({ sheetName: "Kenya" }),
    );
  });

  it("never stores an absent tab when nothing was selected", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async({
        ...GOOGLE_SHEETS_PARAMS,
        parseOptions: { type: "google_sheets" },
      });
    });

    expect(insertGoogleSheetsDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({ sheetName: "Kenya" }),
    );
  });

  it("records the Sheets columns read from the workbook", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async(GOOGLE_SHEETS_PARAMS);
    });

    const insertParams = insertGoogleSheetsDatasetMock.mock.calls[0]![0] as {
      columns: Array<{ name: string }>;
    };
    expect(insertParams.columns.map(prop("name"))).toEqual([
      "county",
      "residents",
    ]);
  });

  it("refuses to save a PDF with no region selected", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await expect(
        result.current[0].async(
          createPdfParams({
            datasetLoadResult: createPdfLoadResult({
              status: "needs_selection",
              numRows: 0,
              columns: [],
              combinedCells: [],
              combinedHeaderRows: 0,
            }),
          }),
        ),
      ).rejects.toThrow(/select a region/i);
    });

    expect(insertPdfFileDatasetMock).not.toHaveBeenCalled();
  });

  it("records the model, the retained original and the page range", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async(
        createPdfParams({
          parseOptions: {
            type: "pdf_file",
            regions: [],
            outputMode: "observations",
            pageRange: [2, 4],
            llmModel: "anthropic/claude-sonnet-5",
          },
        }),
      );
    });

    expect(insertPdfFileDatasetMock).toHaveBeenCalledOnce();
    const params = insertPdfFileDatasetMock.mock.calls[0]![0];
    expect(params.llmModel).toBe("anthropic/claude-sonnet-5");
    expect(params.outputMode).toBe("observations");
    expect(params.hasOriginalFile).toBe(true);
    expect(params.pageRangeStart).toBe(1);
    expect(params.pageRangeEnd).toBe(3);
    expect(params.fingerprint).toEqual(
      expect.objectContaining({ headers: ["subject", "value"], shape: [1, 2] }),
    );
  });

  it("leaves the model unrecorded when rules did all the work", async () => {
    workspaceDatasetsMock.mockReturnValue([[], false]);
    const { result } = renderHook(
      () => {
        return useSaveDataset();
      },
      { wrapper: saveDatasetWrapper },
    );

    await act(async () => {
      await result.current[0].async(createPdfParams());
    });

    expect(insertPdfFileDatasetMock).toHaveBeenCalledOnce();
    expect(insertPdfFileDatasetMock.mock.calls[0]![0].llmModel).toBeUndefined();
  });
});
