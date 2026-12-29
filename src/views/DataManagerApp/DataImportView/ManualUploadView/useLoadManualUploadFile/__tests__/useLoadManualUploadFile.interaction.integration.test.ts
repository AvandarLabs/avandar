// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import { act, renderHook } from "@/test-utils";
import { useLoadManualUploadFile } from "../useLoadManualUploadFile";
import {
  columnSchema,
  drawnRegion,
  dropLocalDatasetMock,
  emptyDocumentMetadata,
  extractPdfRegionsMock,
  notifyErrorMock,
  startPdfImportMock,
  startXlsxImportMock,
  transcodePdfExtractionMock,
  wrapper,
} from "../useLoadManualUploadFileTestHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { ParseManualFileOptions } from "../useLoadManualUploadFile";
import type { Expect, IsEqual } from "@avandar/utils";

describe("useLoadManualUploadFile", () => {
  it("seeds the row shape the extraction resolved, not the request's", async () => {
    startPdfImportMock.mockResolvedValue({
      type: "result",
      pageCount: 1,
      pages: [],
      documentMetadata: emptyDocumentMetadata(),
    });
    extractPdfRegionsMock.mockResolvedValue({
      type: "extract_result",
      tables: [],
      classifications: {},
      resolvedShapes: { r1: "labelled_graphic" },
      combined: {
        outputMode: "observations",
        cells: [["subject", "metric", "value"]],
        headerRows: 1,
      },
    });
    transcodePdfExtractionMock.mockResolvedValue({
      columns: [columnSchema("subject", "VARCHAR")],
      previewRows: [],
    });

    const { result } = renderHook(
      () => {
        return useLoadManualUploadFile();
      },
      { wrapper: wrapper },
    );

    await act(async () => {
      await result.current.loadFile.async({
        type: "pdf_file",
        file: new File(["%PDF-1.7"], "report.pdf", {
          type: "application/pdf",
        }),
        datasetId: "dataset_pdf" as Dataset.Id,
        regions: [drawnRegion()],
      });
    });

    const parseOptions = result.current.dataSourceMetadata?.parseOptions;
    if (parseOptions?.type !== "pdf_file") {
      throw new Error("expected pdf parse options");
    }
    expect(parseOptions.outputMode).toBe("observations");
    // A mode nobody picked must not be sent, or the derived default could
    // never change once a first extraction had resolved one.
    expect(extractPdfRegionsMock).toHaveBeenCalledWith(
      expect.objectContaining({ outputMode: undefined }),
    );
  });

  it("forwards a row shape the user picked", async () => {
    startPdfImportMock.mockResolvedValue({
      type: "result",
      pageCount: 1,
      pages: [],
      documentMetadata: emptyDocumentMetadata(),
    });
    extractPdfRegionsMock.mockResolvedValue({
      type: "extract_result",
      tables: [],
      classifications: {},
      resolvedShapes: { r1: "labelled_graphic" },
      combined: {
        outputMode: "natural",
        cells: [["label", "value"]],
        headerRows: 1,
      },
    });
    transcodePdfExtractionMock.mockResolvedValue({
      columns: [columnSchema("label", "VARCHAR")],
      previewRows: [],
    });

    const { result } = renderHook(
      () => {
        return useLoadManualUploadFile();
      },
      { wrapper: wrapper },
    );

    await act(async () => {
      await result.current.loadFile.async({
        type: "pdf_file",
        file: new File(["%PDF-1.7"], "report.pdf", {
          type: "application/pdf",
        }),
        datasetId: "dataset_pdf" as Dataset.Id,
        regions: [drawnRegion()],
        outputMode: "natural",
        isOutputModeUserChosen: true,
      });
    });

    expect(extractPdfRegionsMock).toHaveBeenCalledWith(
      expect.objectContaining({ outputMode: "natural" }),
    );
  });
  it("ignores a late sheet result after another sheet is selected", async () => {
    const north = Promise.withResolvers<unknown>();
    const south = Promise.withResolvers<unknown>();
    startXlsxImportMock
      .mockImplementationOnce(() => {
        return north.promise;
      })
      .mockImplementationOnce(() => {
        return south.promise;
      });
    const { result } = renderHook(
      () => {
        return useLoadManualUploadFile();
      },
      { wrapper },
    );
    const file = new File(["workbook"], "cities.xlsx");
    const oldId = "old-xlsx" as Dataset.Id;
    const newId = "new-xlsx" as Dataset.Id;
    let first: Promise<unknown>;
    let second: Promise<unknown>;
    await act(async () => {
      first = result.current.loadFile.async({
        type: "xlsx_file",
        file,
        datasetId: oldId,
        sheetName: "North",
      });
    });
    await act(async () => {
      second = result.current.loadFile.async({
        type: "xlsx_file",
        file,
        datasetId: newId,
        sheetName: "South",
      });
    });
    await act(async () => {
      south.resolve({
        sheets: ["North", "South"],
        defaultSheet: "South",
        columns: [
          columnSchema("city", "VARCHAR"),
          columnSchema("cases", "BIGINT"),
        ],
        previewRows: [
          { city: "Southbank", cases: 202 },
          { city: "Southfield", cases: 203 },
        ],
      });
      await second!;
    });
    await act(async () => {
      north.resolve({
        sheets: ["North", "South"],
        defaultSheet: "North",
        columns: [columnSchema("city", "VARCHAR")],
        previewRows: [{ city: "Northport" }],
      });
      await first!.catch(() => {});
    });
    expect(result.current.previewRows).toEqual([
      { city: "Southbank", cases: 202 },
      { city: "Southfield", cases: 203 },
    ]);
    expect(result.current.dataSourceMetadata?.datasetLoadResult.datasetId).toBe(
      newId,
    );
  });

  it("loads a replacement even if discarding the previous workbook fails", async () => {
    startXlsxImportMock.mockResolvedValue({
      sheets: ["North"],
      defaultSheet: "North",
      columns: [columnSchema("cases", "BIGINT")],
      previewRows: [{ cases: 1 }],
    });
    const { result } = renderHook(
      () => {
        return useLoadManualUploadFile();
      },
      { wrapper },
    );
    const file = new File(["workbook"], "cases.xlsx");
    await act(async () => {
      await result.current.loadFile.async({
        type: "xlsx_file",
        file,
        datasetId: "previous" as Dataset.Id,
      });
    });
    dropLocalDatasetMock.mockRejectedValueOnce(new Error("cleanup failed"));
    const datasetId = "replacement" as Dataset.Id;
    await act(async () => {
      await result.current.loadFile.async({
        type: "xlsx_file",
        file,
        datasetId,
      });
    });
    expect(result.current.dataSourceMetadata?.datasetLoadResult.datasetId).toBe(
      datasetId,
    );
    expect(result.current.previewRows).toEqual([{ cases: 1 }]);
  });

  it.each([
    [
      "a known cause",
      new XlsxImportError({ code: "legacy-xls" }),
      "Avandar cannot read the older .xls format.",
    ],
    [
      "an unknown cause",
      new Error("Conversion Error: read_xlsx"),
      "Avandar could not read this workbook.",
    ],
  ])("explains a workbook that fails with %s", async (_, error, message) => {
    startXlsxImportMock.mockRejectedValueOnce(error);
    const { result } = renderHook(
      () => {
        return useLoadManualUploadFile();
      },
      { wrapper },
    );
    await act(async () => {
      await result.current.loadFile
        .async({
          type: "xlsx_file",
          file: new File(["workbook"], "cities.xls"),
          datasetId: "failed-xlsx" as Dataset.Id,
        })
        .catch(() => {});
    });
    expect(notifyErrorMock).toHaveBeenLastCalledWith({
      title: "Could not read this file",
      message: expect.stringContaining(message),
    });
  });

  it("does not restore a cleared workbook when a sniff finishes", async () => {
    const pending = Promise.withResolvers<unknown>();
    startXlsxImportMock.mockImplementationOnce(() => {
      return pending.promise;
    });
    const { result } = renderHook(
      () => {
        return useLoadManualUploadFile();
      },
      { wrapper },
    );
    let load: Promise<unknown>;
    await act(async () => {
      load = result.current.loadFile.async({
        type: "xlsx_file",
        file: new File(["workbook"], "cities.xlsx"),
        datasetId: "clear-xlsx" as Dataset.Id,
      });
    });
    await act(async () => {
      return result.current.clearLoadedFile();
    });
    await act(async () => {
      pending.resolve({
        sheets: ["North"],
        defaultSheet: "North",
        columns: [columnSchema("city", "VARCHAR")],
        previewRows: [{ city: "Northport" }],
      });
      await load!.catch(() => {});
    });
    expect(result.current.previewRows).toBeUndefined();
    expect(result.current.dataSourceMetadata).toBeUndefined();
  });
});

// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore ignore unused variable warning
type _TypeTests = [
  /**
   * Ensure all manually importable file types are covered here. This should
   * have no error. If there is an error here, it means that we are missing an
   * ImportableFileType in our ParseFileOptions.
   */
  Expect<
    IsEqual<
      Exclude<
        ParseManualFileOptions["type"],
        DatasetSource.ManuallyUploadableSourceType
      >,
      never
    >
  >,
];

/* Register fixture mocks before Vitest loads the component dependencies. */
await vi.hoisted(async () => {
  await import("../useLoadManualUploadFileTestHelpers");
});
