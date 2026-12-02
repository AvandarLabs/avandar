/**
 * Characterization tests for the source-type dispatch in
 * `getRelationSources.ts`.
 */

import { beforeEach, describe, expect, it } from "vitest";
import {
  CSV_ID,
  csvGetAllMock,
  datasetGetAllMock,
  GOOGLE_SHEETS_ID,
  googleSheetsGetAllMock,
  MISSING_ID,
  OPEN_DATA_ID,
  openDataGetAllMock,
  POSTGRES_TABLE_ID,
  postgresTableGetAllMock,
  resetRelationSourcesMocks,
  VIRTUAL_ID,
  virtualGetAllMock,
  XLSX_ID,
  xlsxGetAllMock,
} from "@/clients/qetl/QueryMediator/__tests__/getRelationSources.fixtures";

beforeEach(() => {
  resetRelationSourcesMocks();
});

describe("getRelationSources", () => {
  it("pairs a csv_file dataset with its source record", async () => {
    const dataset = {
      id: CSV_ID,
      name: "csv dataset",
      sourceType: "csv_file" as const,
      workspaceId: "workspace-1",
    };
    const sourceDataset = { datasetId: CSV_ID, delimiter: "," };
    datasetGetAllMock.mockResolvedValue([dataset]);
    csvGetAllMock.mockResolvedValue([sourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([CSV_ID]);

    expect(result).toEqual([
      { dataset, sourceType: "csv_file", sourceDataset },
    ]);
  });

  it("pairs an xlsx_file dataset with its source record", async () => {
    const dataset = {
      id: XLSX_ID,
      name: "xlsx dataset",
      sourceType: "xlsx_file" as const,
      workspaceId: "workspace-1",
    };
    const sourceDataset = { datasetId: XLSX_ID, sheetName: "Sheet1" };
    datasetGetAllMock.mockResolvedValue([dataset]);
    xlsxGetAllMock.mockResolvedValue([sourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([XLSX_ID]);

    expect(result).toEqual([
      { dataset, sourceType: "xlsx_file", sourceDataset },
    ]);
  });

  it("pairs a virtual dataset with its source record", async () => {
    const dataset = {
      id: VIRTUAL_ID,
      name: "virtual dataset",
      sourceType: "virtual" as const,
      workspaceId: "workspace-1",
    };
    const sourceDataset = { datasetId: VIRTUAL_ID, rawSql: "SELECT 1" };
    datasetGetAllMock.mockResolvedValue([dataset]);
    virtualGetAllMock.mockResolvedValue([sourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([VIRTUAL_ID]);

    expect(result).toEqual([{ dataset, sourceType: "virtual", sourceDataset }]);
  });

  it("pairs an open_data dataset with its source record", async () => {
    const dataset = {
      id: OPEN_DATA_ID,
      name: "open data dataset",
      sourceType: "open_data" as const,
      workspaceId: "workspace-1",
    };
    const sourceDataset = { datasetId: OPEN_DATA_ID, sourceUrl: "https://x" };
    datasetGetAllMock.mockResolvedValue([dataset]);
    openDataGetAllMock.mockResolvedValue([sourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([OPEN_DATA_ID]);

    expect(result).toEqual([
      { dataset, sourceType: "open_data", sourceDataset },
    ]);
  });

  it("pairs a google_sheets dataset with its source record", async () => {
    const dataset = {
      id: GOOGLE_SHEETS_ID,
      name: "google sheets dataset",
      sourceType: "google_sheets" as const,
      workspaceId: "workspace-1",
    };
    const sourceDataset = {
      datasetId: GOOGLE_SHEETS_ID,
      googleDocumentId: "1sheetFileId",
      sheetName: "Kenya",
    };
    datasetGetAllMock.mockResolvedValue([dataset]);
    googleSheetsGetAllMock.mockResolvedValue([sourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([GOOGLE_SHEETS_ID]);

    expect(result).toEqual([
      { dataset, sourceType: "google_sheets", sourceDataset },
    ]);
  });

  it("pairs a postgres_table dataset with its source record", async () => {
    const dataset = {
      id: POSTGRES_TABLE_ID,
      name: "postgres table dataset",
      sourceType: "postgres_table" as const,
      workspaceId: "workspace-1",
    };
    const sourceDataset = {
      datasetId: POSTGRES_TABLE_ID,
      connectionId: "connection-1",
      schemaName: "public",
      tableName: "customers",
      relationKind: "table" as const,
    };
    datasetGetAllMock.mockResolvedValue([dataset]);
    postgresTableGetAllMock.mockResolvedValue([sourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([POSTGRES_TABLE_ID]);

    expect(result).toEqual([
      { dataset, sourceType: "postgres_table", sourceDataset },
    ]);
  });

  it("returns nothing when no relations are requested", async () => {
    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");

    await expect(getRelationSources([])).resolves.toEqual([]);
    expect(csvGetAllMock).not.toHaveBeenCalled();
  });

  it("silently drops a dataset that has no source record", async () => {
    const dataset = {
      id: CSV_ID,
      name: "csv dataset",
      sourceType: "csv_file" as const,
      workspaceId: "workspace-1",
    };
    datasetGetAllMock.mockResolvedValue([dataset]);
    csvGetAllMock.mockResolvedValue([]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");

    await expect(getRelationSources([CSV_ID])).resolves.toEqual([]);
  });

  it("emits an extractor with an undefined dataset for an orphan source record", async () => {
    const dataset = {
      id: CSV_ID,
      name: "csv dataset",
      sourceType: "csv_file" as const,
      workspaceId: "workspace-1",
    };
    const orphanSourceDataset = { datasetId: MISSING_ID, delimiter: "," };
    datasetGetAllMock.mockResolvedValue([dataset]);
    csvGetAllMock.mockResolvedValue([orphanSourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([CSV_ID]);

    expect(result).toEqual([
      {
        dataset: undefined,
        sourceType: "csv_file",
        sourceDataset: orphanSourceDataset,
      },
    ]);
  });

  it("pairs google_sheets and csv_file datasets in the same batch", async () => {
    const csvDataset = {
      id: CSV_ID,
      name: "csv dataset",
      sourceType: "csv_file" as const,
      workspaceId: "workspace-1",
    };
    const googleSheetsDataset = {
      id: GOOGLE_SHEETS_ID,
      name: "google sheets dataset",
      sourceType: "google_sheets" as const,
      workspaceId: "workspace-1",
    };
    const csvSourceDataset = { datasetId: CSV_ID, delimiter: "," };
    const sheetsSourceDataset = {
      datasetId: GOOGLE_SHEETS_ID,
      googleDocumentId: "1sheetFileId",
      sheetName: "Kenya",
    };
    datasetGetAllMock.mockResolvedValue([csvDataset, googleSheetsDataset]);
    csvGetAllMock.mockResolvedValue([csvSourceDataset]);
    googleSheetsGetAllMock.mockResolvedValue([sheetsSourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([CSV_ID, GOOGLE_SHEETS_ID]);

    expect(result).toEqual(
      expect.arrayContaining([
        {
          dataset: csvDataset,
          sourceType: "csv_file",
          sourceDataset: csvSourceDataset,
        },
        {
          dataset: googleSheetsDataset,
          sourceType: "google_sheets",
          sourceDataset: sheetsSourceDataset,
        },
      ]),
    );
    expect(result).toHaveLength(2);
  });

  it("matches multiple csv_file datasets in one call by their own datasetId", async () => {
    const firstDataset = {
      id: CSV_ID,
      name: "first csv dataset",
      sourceType: "csv_file" as const,
      workspaceId: "workspace-1",
    };
    const secondDataset = {
      id: XLSX_ID,
      name: "second csv dataset",
      sourceType: "csv_file" as const,
      workspaceId: "workspace-1",
    };
    const firstSourceDataset = { datasetId: CSV_ID, delimiter: "," };
    const secondSourceDataset = { datasetId: XLSX_ID, delimiter: ";" };
    datasetGetAllMock.mockResolvedValue([firstDataset, secondDataset]);
    csvGetAllMock.mockResolvedValue([secondSourceDataset, firstSourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([CSV_ID, XLSX_ID]);

    expect(result).toEqual([
      {
        dataset: secondDataset,
        sourceType: "csv_file",
        sourceDataset: secondSourceDataset,
      },
      {
        dataset: firstDataset,
        sourceType: "csv_file",
        sourceDataset: firstSourceDataset,
      },
    ]);
  });

  it("scopes each source type's getAll call to only that bucket's ids", async () => {
    const csvDataset = {
      id: CSV_ID,
      name: "csv dataset",
      sourceType: "csv_file" as const,
      workspaceId: "workspace-1",
    };
    const virtualDataset = {
      id: VIRTUAL_ID,
      name: "virtual dataset",
      sourceType: "virtual" as const,
      workspaceId: "workspace-1",
    };
    datasetGetAllMock.mockResolvedValue([csvDataset, virtualDataset]);
    csvGetAllMock.mockResolvedValue([]);
    virtualGetAllMock.mockResolvedValue([]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    await getRelationSources([CSV_ID, VIRTUAL_ID]);

    expect(csvGetAllMock).toHaveBeenCalledWith({
      where: { dataset_id: { in: [CSV_ID] } },
    });
    expect(virtualGetAllMock).toHaveBeenCalledWith({
      where: { dataset_id: { in: [VIRTUAL_ID] } },
    });
  });

  it("dispatches a mixed request to each source's extractor, in the order source types are first seen in the dataset list (observed, not asserted as designed)", async () => {
    const csvDataset = {
      id: CSV_ID,
      name: "csv dataset",
      sourceType: "csv_file" as const,
      workspaceId: "workspace-1",
    };
    const virtualDataset = {
      id: VIRTUAL_ID,
      name: "virtual dataset",
      sourceType: "virtual" as const,
      workspaceId: "workspace-1",
    };
    const openDataDataset = {
      id: OPEN_DATA_ID,
      name: "open data dataset",
      sourceType: "open_data" as const,
      workspaceId: "workspace-1",
    };
    const csvSourceDataset = { datasetId: CSV_ID, delimiter: "," };
    const virtualSourceDataset = { datasetId: VIRTUAL_ID, rawSql: "SELECT 1" };
    const openDataSourceDataset = {
      datasetId: OPEN_DATA_ID,
      sourceUrl: "https://x",
    };
    datasetGetAllMock.mockResolvedValue([
      virtualDataset,
      csvDataset,
      openDataDataset,
    ]);
    csvGetAllMock.mockResolvedValue([csvSourceDataset]);
    virtualGetAllMock.mockResolvedValue([virtualSourceDataset]);
    openDataGetAllMock.mockResolvedValue([openDataSourceDataset]);

    const { getRelationSources } =
      await import("@/clients/qetl/QueryMediator/getRelationSources");
    const result = await getRelationSources([VIRTUAL_ID, CSV_ID, OPEN_DATA_ID]);

    expect(result).toEqual([
      {
        dataset: virtualDataset,
        sourceType: "virtual",
        sourceDataset: virtualSourceDataset,
      },
      {
        dataset: csvDataset,
        sourceType: "csv_file",
        sourceDataset: csvSourceDataset,
      },
      {
        dataset: openDataDataset,
        sourceType: "open_data",
        sourceDataset: openDataSourceDataset,
      },
    ]);
  });
});
