import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  BINDINGS_QUERY_KEY,
  COLUMNS_QUERY_KEY,
  bindingsGetAllMock,
  codeListsGetAllMock,
  columnsGetAllMock,
  DATASET_ID,
  LIST_ID,
  GENDER,
  SEX_PAIRS,
  makeBinding,
  makeCodeList,
} from "./loadColumnReplacements.fixtures";

const { LoadColumnReplacements } = await import("../LoadColumnReplacements");

describe("LoadColumnReplacements.loadColumnReplacements", () => {
  it("reads nothing for a query that names no dataset", async () => {
    const loaded = await LoadColumnReplacements.loadColumnReplacements([]);

    expect(loaded).toEqual({
      replacementsByDatasetId: {},
      projectionKeyByDatasetId: {},
    });
    expect(columnsGetAllMock).not.toHaveBeenCalled();
    expect(bindingsGetAllMock).not.toHaveBeenCalled();
  });

  it("reads no code list when no column converts", async () => {
    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(codeListsGetAllMock).not.toHaveBeenCalled();
    expect(bindingsGetAllMock).toHaveBeenCalledWith({
      where: { dataset_id: { in: [DATASET_ID] }, mode: { eq: "convert" } },
    });
    expect(loaded.projectionKeyByDatasetId[DATASET_ID]).toBeDefined();
  });

  it("converts a column with its live code list", async () => {
    bindingsGetAllMock.mockResolvedValue([makeBinding()]);
    codeListsGetAllMock.mockResolvedValue([makeCodeList(SEX_PAIRS)]);

    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(codeListsGetAllMock).toHaveBeenCalledWith({
      where: { id: { in: [LIST_ID] } },
    });
    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      expect.objectContaining({
        originalName: "GENDER",
        valueMapping: expect.objectContaining({
          direction: "decode",
          pairs: SEX_PAIRS,
        }),
      }),
    ]);
  });

  it("converts a pinned column with its pinned pairs, reading no code list", async () => {
    bindingsGetAllMock.mockResolvedValue([
      makeBinding({ pinnedPairs: SEX_PAIRS, pinnedIsOrdered: false }),
    ]);

    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(codeListsGetAllMock).not.toHaveBeenCalled();
    expect(
      loaded.replacementsByDatasetId[DATASET_ID]?.[0]?.valueMapping?.pairs,
    ).toEqual(SEX_PAIRS);
  });

  it("gives a relabeled list a new projection key", async () => {
    bindingsGetAllMock.mockResolvedValue([makeBinding()]);
    codeListsGetAllMock.mockResolvedValue([makeCodeList(SEX_PAIRS)]);
    const before = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);
    codeListsGetAllMock.mockResolvedValue([
      makeCodeList([
        { code: "1", label: "Man", acceptedSpellings: [], isMissing: false },
      ]),
    ]);

    const after = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(after.projectionKeyByDatasetId[DATASET_ID]).not.toBe(
      before.projectionKeyByDatasetId[DATASET_ID],
    );
  });

  it("reads the columns again once they are invalidated, so a column converted since converts to labels", async () => {
    // Read before converting: GENDER holds its codes as numbers.
    columnsGetAllMock.mockResolvedValue([
      Model.make("DatasetColumn", { ...GENDER, dataType: "bigint" }),
    ]);
    await LoadColumnReplacements.loadColumnReplacements([DATASET_ID]);
    // Converting retypes GENDER to text and invalidates the columns.
    columnsGetAllMock.mockResolvedValue([GENDER]);
    bindingsGetAllMock.mockResolvedValue([
      makeBinding({ pinnedPairs: SEX_PAIRS, pinnedIsOrdered: false }),
    ]);
    await AvaQueryClient.invalidateQueries({ queryKey: COLUMNS_QUERY_KEY });

    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(
      loaded.replacementsByDatasetId[DATASET_ID]?.[0]?.valueMapping
        ?.outputDataType,
    ).toBe("varchar");
  });

  it("builds replacements from the cached columns when a fresh read fails", async () => {
    AvaQueryClient.setQueryData(COLUMNS_QUERY_KEY, [GENDER]);
    // Out of date, so the read is attempted rather than served from cache.
    await AvaQueryClient.invalidateQueries({ queryKey: COLUMNS_QUERY_KEY });
    columnsGetAllMock.mockRejectedValue(new Error("Failed to fetch"));
    bindingsGetAllMock.mockResolvedValue([
      makeBinding({ pinnedPairs: SEX_PAIRS, pinnedIsOrdered: false }),
    ]);

    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(columnsGetAllMock).toHaveBeenCalled();
    expect(
      loaded.replacementsByDatasetId[DATASET_ID]?.[0]?.valueMapping
        ?.outputDataType,
    ).toBe("varchar");
  });

  it("converts with the cached bindings when a fresh read fails", async () => {
    AvaQueryClient.setQueryData(BINDINGS_QUERY_KEY, [
      makeBinding({ pinnedPairs: SEX_PAIRS, pinnedIsOrdered: false }),
    ]);
    bindingsGetAllMock.mockRejectedValue(new Error("Failed to fetch"));

    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(
      loaded.replacementsByDatasetId[DATASET_ID]?.[0]?.valueMapping,
    ).toBeDefined();
  });

  it("loads unconverted, and never fails the query, when nothing can be read", async () => {
    bindingsGetAllMock.mockRejectedValue(new Error("Failed to fetch"));

    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      // Without its conversion GENDER is only a retyped column.
      { originalName: "GENDER", alias: undefined, dataType: "VARCHAR" },
    ]);
  });

  it("loads with no replacements and no keys, and never fails the query, when the columns cannot be read", async () => {
    // Offline with nothing cached: no key means a loaded view stays current,
    // and an unloaded one loads as its Parquet holds it.
    columnsGetAllMock.mockRejectedValue(new Error("Failed to fetch"));

    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);

    expect(loaded).toEqual({
      replacementsByDatasetId: {},
      projectionKeyByDatasetId: {},
    });
    expect(bindingsGetAllMock).not.toHaveBeenCalled();
  });
});
