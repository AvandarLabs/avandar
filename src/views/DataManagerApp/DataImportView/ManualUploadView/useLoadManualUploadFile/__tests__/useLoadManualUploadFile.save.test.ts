// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { useLoadManualUploadFile } from "../useLoadManualUploadFile";
import {
  columnSchema,
  dropLocalDatasetMock,
  startCsvImportMock,
  startXlsxImportMock,
  wrapper,
} from "../useLoadManualUploadFileTestHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

describe("useLoadManualUploadFile save protection", () => {
  it.each(["saved", "rejected", "unknown"] as const)(
    "drops a workbook after unmount only once its pending save is rejected (outcome=%s)",
    async (outcome) => {
      startXlsxImportMock.mockResolvedValueOnce({
        sheets: ["North"],
        defaultSheet: "North",
        columns: [columnSchema("cases", "BIGINT")],
        previewRows: [{ cases: 1 }],
      });
      const { result, unmount } = renderHook(
        () => {
          return useLoadManualUploadFile();
        },
        { wrapper },
      );
      const datasetId = "pending-save" as Dataset.Id;
      await act(async () => {
        await result.current.loadFile.async({
          type: "xlsx_file",
          file: new File(["workbook"], "cases.xlsx"),
          datasetId,
        });
      });
      const finish = result.current.protectSave(datasetId)!;
      const drops = dropLocalDatasetMock.mock.calls.length;
      await act(async () => {
        unmount();
      });
      expect(dropLocalDatasetMock.mock.calls.length).toBe(drops);
      await act(async () => {
        finish(outcome);
      });
      expect(dropLocalDatasetMock.mock.calls.length).toBe(
        drops + Number(outcome === "rejected"),
      );
    },
  );

  it("keeps a saved workbook when a later submit is refused", async () => {
    startXlsxImportMock.mockResolvedValueOnce({
      sheets: ["North"],
      defaultSheet: "North",
      columns: [columnSchema("cases", "BIGINT")],
      previewRows: [{ cases: 1 }],
    });
    const { result, unmount } = renderHook(
      () => {
        return useLoadManualUploadFile();
      },
      { wrapper },
    );
    const datasetId = "saved-then-refused" as Dataset.Id;
    await act(async () => {
      await result.current.loadFile.async({
        type: "xlsx_file",
        file: new File(["workbook"], "cases.xlsx"),
        datasetId,
      });
    });
    await act(async () => {
      result.current.protectSave(datasetId)!("saved");
      result.current.protectSave(datasetId)!("rejected");
    });
    dropLocalDatasetMock.mockClear();

    await act(async () => {
      unmount();
    });

    expect(dropLocalDatasetMock).not.toHaveBeenCalled();
  });

  it.each([
    { exit: "clearing the file", nextType: undefined },
    { exit: "loading another workbook", nextType: "xlsx_file" },
    { exit: "loading a CSV", nextType: "csv_file" },
  ] as const)(
    "keeps a workbook the server may hold after $exit",
    async ({ nextType }) => {
      startXlsxImportMock.mockResolvedValue({
        sheets: ["North"],
        defaultSheet: "North",
        columns: [columnSchema("cases", "BIGINT")],
        previewRows: [{ cases: 1 }],
      });
      startCsvImportMock.mockResolvedValue({
        columns: [columnSchema("cases", "BIGINT")],
        previewRows: [{ cases: 1 }],
        csvSniff: {},
      });
      const { result } = renderHook(
        () => {
          return useLoadManualUploadFile();
        },
        { wrapper },
      );
      const datasetId = "uncertain-save" as Dataset.Id;
      await act(async () => {
        await result.current.loadFile.async({
          type: "xlsx_file",
          file: new File(["workbook"], "cases.xlsx"),
          datasetId,
        });
      });
      await act(async () => {
        result.current.protectSave(datasetId)!("unknown");
      });
      dropLocalDatasetMock.mockClear();

      await act(async () => {
        if (nextType) {
          await result.current.loadFile.async({
            type: nextType,
            file: new File(["next"], "next"),
            datasetId: "next-load" as Dataset.Id,
          });
        } else {
          result.current.clearLoadedFile();
        }
      });

      expect(dropLocalDatasetMock).not.toHaveBeenCalled();
    },
  );

  it("keeps the saved workbook COPY alive when the form unmounts", async () => {
    startXlsxImportMock.mockResolvedValueOnce({
      sheets: ["North"],
      defaultSheet: "North",
      columns: [columnSchema("cases", "BIGINT")],
      previewRows: [{ cases: 1 }],
    });
    const { result, unmount } = renderHook(
      () => {
        return useLoadManualUploadFile();
      },
      {
        wrapper,
      },
    );
    const datasetId = "saved-xlsx" as Dataset.Id;
    await act(async () => {
      await result.current.loadFile.async({
        type: "xlsx_file",
        file: new File(["workbook"], "cases.xlsx"),
        datasetId,
      });
      result.current.markSaved(datasetId);
    });
    const request = startXlsxImportMock.mock.calls.at(-1)?.[0];
    const drops = dropLocalDatasetMock.mock.calls.length;
    await act(async () => {
      unmount();
    });
    expect(request?.signal.aborted).toBe(false);
    expect(dropLocalDatasetMock.mock.calls.length).toBe(drops);
  });
});

/* Register fixture mocks before Vitest loads the component dependencies. */
await vi.hoisted(async () => {
  await import("../useLoadManualUploadFileTestHelpers");
});
