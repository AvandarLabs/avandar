import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  BASE_PARAMS,
  CONFIG,
  datasetMocks,
} from "@/clients/datasets/DatasetClient/__tests__/createDatasetMutations.fixtures";
import { createDatasetMutations } from "@/clients/datasets/DatasetClient/createDatasetMutations";
import { DatasetDeleteError } from "@/clients/datasets/DatasetClient/DatasetDeleteError";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetMutationConfig } from "@/clients/datasets/DatasetClient/DatasetClient.types";

describe("fullDelete", () => {
  const datasetId = BASE_PARAMS.datasetId;
  const workspaceId = BASE_PARAMS.workspaceId;
  const seenDataset = createPartialDoubleForTest<Dataset.T>({
    id: datasetId,
    workspaceId,
    name: "Cases by week",
    sourceType: "csv_file",
  });
  let callOrder: string[];
  let getByIdMock: ReturnType<typeof vi.fn>;
  let deleteRowMock: ReturnType<typeof vi.fn>;

  const _fullDelete = (): Promise<{ wasDeleted: boolean }> => {
    const config = {
      ...CONFIG,
      client: { getById: getByIdMock, delete: deleteRowMock, getAll: vi.fn() },
    } as DatasetMutationConfig;
    return createDatasetMutations(config).fullDelete({ from: seenDataset });
  };

  const _recordCall = ({
    name,
    mock,
    result,
  }: {
    name: string;
    mock: ReturnType<typeof vi.fn>;
    result: unknown;
  }): void => {
    mock.mockImplementation(async () => {
      callOrder.push(name);
      return result;
    });
  };

  /** Makes the row readable before the delete and, by default, gone after. */
  const _stubRowReads = (
    options: Readonly<{ sourceType: string; isRowStillThere?: boolean }>,
  ): void => {
    const row = { id: datasetId, workspaceId, sourceType: options.sourceType };
    getByIdMock.mockReset();
    getByIdMock
      .mockImplementationOnce(async () => {
        callOrder.push("readRow");
        return row;
      })
      .mockImplementationOnce(async () => {
        callOrder.push("readRowBack");
        return options.isRowStillThere ? row : undefined;
      });
  };

  beforeEach(() => {
    callOrder = [];
    getByIdMock = vi.fn();
    deleteRowMock = vi.fn();
    Object.values(datasetMocks).forEach((mock) => {
      mock.mockReset();
    });
    _recordCall({
      name: "canAccess",
      mock: datasetMocks.canAccessResourceMock,
      result: true,
    });
    _recordCall({
      name: "deleteParquet",
      mock: datasetMocks.deleteParquetMock,
      result: undefined,
    });
    _recordCall({
      name: "deleteOriginal",
      mock: datasetMocks.deleteOriginalFileMock,
      result: undefined,
    });
    _recordCall({ name: "deleteRow", mock: deleteRowMock, result: undefined });
    _recordCall({
      name: "deleteLocal",
      mock: datasetMocks.deleteLocalDatasetMock,
      result: undefined,
    });
    _recordCall({
      name: "dropDuckDb",
      mock: datasetMocks.dropDuckDbTableMock,
      result: undefined,
    });
    datasetMocks.getLocalDatasetMock.mockResolvedValue(undefined);
    _stubRowReads({ sourceType: "csv_file" });
  });

  it("checks admin access before the files, then deletes the row and reads it back", async () => {
    await _fullDelete();

    expect(callOrder).toEqual([
      "readRow",
      "canAccess",
      "deleteParquet",
      "deleteRow",
      "readRowBack",
    ]);
  });

  it("says that it deleted the dataset once the row is gone", async () => {
    expect(await _fullDelete()).toEqual({ wasDeleted: true });
  });

  it("names the dataset that the person saw when a colleague renamed it since", async () => {
    getByIdMock.mockReset();
    getByIdMock
      .mockResolvedValueOnce({ ...seenDataset, name: "Renamed" })
      .mockResolvedValueOnce(undefined);

    await _fullDelete();

    expect(deleteRowMock).toHaveBeenCalledWith({ from: seenDataset });
  });

  it("asks for admin access to the dataset through the user client", async () => {
    // `UserClient.canAccessResource` goes through the platform server API,
    // never the webview's Supabase client: on desktop the webview holds no
    // session and only the main process carries the token.
    await _fullDelete();

    expect(datasetMocks.canAccessResourceMock).toHaveBeenCalledWith({
      resourceType: "dataset",
      resourceId: datasetId,
      minRole: "admin",
    });
  });

  it("leaves Storage and the row alone when the user is not a dataset admin", async () => {
    // A pdf dataset, so the retained original is in play and a check moved
    // after its deletion would turn this red.
    _stubRowReads({ sourceType: "pdf_file" });
    _recordCall({
      name: "canAccess",
      mock: datasetMocks.canAccessResourceMock,
      result: false,
    });

    await expect(_fullDelete()).rejects.toMatchObject({
      name: "DatasetDeleteError",
      reason: "not_allowed",
    });

    expect(callOrder).toEqual(["readRow", "canAccess"]);
  });

  it("leaves Storage and the row alone when the access check itself fails", async () => {
    _stubRowReads({ sourceType: "pdf_file" });
    datasetMocks.canAccessResourceMock.mockImplementation(async () => {
      callOrder.push("canAccess");
      throw new Error("rpc unavailable");
    });

    await expect(_fullDelete()).rejects.toThrow("rpc unavailable");

    expect(callOrder).toEqual(["readRow", "canAccess"]);
  });

  it("does not delete the row when the parquet delete fails", async () => {
    datasetMocks.deleteParquetMock.mockRejectedValue(new Error("storage down"));

    await expect(_fullDelete()).rejects.toThrow("storage down");

    expect(deleteRowMock).not.toHaveBeenCalled();
  });

  it("throws when the row is still there after the delete", async () => {
    // A delete that RLS refuses succeeds with zero rows, so only reading the
    // row back proves it was removed.
    _stubRowReads({ sourceType: "csv_file", isRowStillThere: true });

    const error = await _fullDelete().catch((caught: unknown) => {
      return caught;
    });

    expect(error).toBeInstanceOf(DatasetDeleteError);
    expect(error).toMatchObject({ reason: "still_present", datasetId });
  });

  it("keeps the local copy when the row is still there after the delete", async () => {
    _stubRowReads({ sourceType: "csv_file", isRowStillThere: true });
    datasetMocks.getLocalDatasetMock.mockResolvedValue({ datasetId });

    await _fullDelete().catch(() => {
      return undefined;
    });

    expect(datasetMocks.deleteLocalDatasetMock).not.toHaveBeenCalled();
    expect(datasetMocks.dropDuckDbTableMock).not.toHaveBeenCalled();
  });

  it("removes the local copy after the row is confirmed gone", async () => {
    datasetMocks.getLocalDatasetMock.mockResolvedValue({ datasetId });

    await _fullDelete();

    expect(callOrder.slice(-3)).toEqual([
      "readRowBack",
      "deleteLocal",
      "dropDuckDb",
    ]);
  });

  it("does not remove a retained original for a source that keeps none", async () => {
    await _fullDelete();

    expect(datasetMocks.deleteOriginalFileMock).not.toHaveBeenCalled();
  });

  it("removes the retained original of a pdf dataset", async () => {
    _stubRowReads({ sourceType: "pdf_file" });

    await _fullDelete();

    expect(datasetMocks.deleteOriginalFileMock).toHaveBeenCalledWith({
      workspaceId,
      datasetId,
      fileExtension: "pdf",
    });
  });

  it("removes the retained original after the parquet and before the row", async () => {
    _stubRowReads({ sourceType: "pdf_file" });

    await _fullDelete();

    expect(callOrder).toEqual([
      "readRow",
      "canAccess",
      "deleteParquet",
      "deleteOriginal",
      "deleteRow",
      "readRowBack",
    ]);
  });

  it("still deletes the row when the retained original cannot be removed", async () => {
    _stubRowReads({ sourceType: "pdf_file" });
    datasetMocks.deleteOriginalFileMock.mockRejectedValue(
      new Error("storage down"),
    );

    await _fullDelete();

    expect(deleteRowMock).toHaveBeenCalledTimes(1);
  });

  it("removes only the local copy of a row the user cannot read", async () => {
    getByIdMock.mockReset();
    getByIdMock.mockResolvedValue(undefined);
    datasetMocks.getLocalDatasetMock.mockResolvedValue({ datasetId });

    expect(await _fullDelete()).toEqual({ wasDeleted: false });

    expect(datasetMocks.canAccessResourceMock).not.toHaveBeenCalled();
    expect(datasetMocks.deleteParquetMock).not.toHaveBeenCalled();
    expect(deleteRowMock).not.toHaveBeenCalled();
    expect(callOrder).toEqual(["deleteLocal", "dropDuckDb"]);
  });
});
