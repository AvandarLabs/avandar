import { uuid } from "$/lib/uuid";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { runBackgroundParquetTranscoding } from "./runBackgroundParquetTranscoding/runBackgroundParquetTranscoding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type { PreparedXlsx } from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";
import type {
  LocalDataset,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";

async function _claimCachedWorkbook(row: LocalDataset) {
  const owner = uuid();
  const current = await AvaDexie.DB.transaction(
    "rw",
    AvaDexie.DB.LocalDataset,
    async () => {
      const cached = await AvaDexie.DB.LocalDataset.get(row.datasetId);
      if (
        !cached?.sourceBytes ||
        cached.parseStatus === "ready" ||
        cached.importOwner !== row.importOwner ||
        cached.parseStartedAt !== row.parseStartedAt ||
        cached.sourceFileType !== "xlsx" ||
        cached.parseOptions?.type !== "xlsx"
      ) {
        return undefined;
      }
      await AvaDexie.DB.LocalDataset.update(row.datasetId, {
        importOwner: owner,
        lastSourceAccessedAt: Date.now(),
      });
      return cached;
    },
  );
  return { owner, current };
}

async function _prepareSavedResumeSource({
  source,
  datasetId,
  signal,
}: {
  signal?: AbortSignal;
  source: { file: File; options: LocalDatasetXlsxParseOptions };
  datasetId: Dataset.Id;
}): Promise<{
  prepared?: PreparedXlsx;
  savedColumns?: Awaited<
    ReturnType<
      typeof import("./StartXlsxImport").StartXlsxImport.readSavedXlsxColumns
    >
  >;
}> {
  const { DatasetClient } =
    await import("@/clients/datasets/DatasetClient/DatasetClient");
  const dataset = await DatasetClient.getOne({
    where: { id: { eq: datasetId } },
  });
  if (!dataset) {
    return {};
  }
  const { StartXlsxImport } = await import("./StartXlsxImport");
  const savedColumns = await StartXlsxImport.readSavedXlsxColumns(datasetId);
  const prepared = await DuckDbClient.sniffXlsx({
    file: source.file,
    sheet: source.options.sheet,
    hasHeader: source.options.hasHeader,
    rowsToSkip: source.options.rowsToSkip,
    maxPreviewRows: 0,
    signal,
    expectedOriginalNames:
      StartXlsxImport.getSavedXlsxOriginalNamesFromColumns(savedColumns),
  });
  if (!prepared.rowCount) {
    throw new XlsxImportError({ code: "no-data-rows" });
  }
  return { prepared, savedColumns };
}

/**
 * Resumes only the source captured before waiting for its dataset lease.
 *
 * Called only by `localDatasetMutations`.
 */
async function _resumeOwnedWorkbook({
  row,
  signal,
  lease,
}: {
  row: LocalDataset;
  signal?: AbortSignal;
  lease: DatasetDuckDbLease;
}): Promise<DuckDbLoadXlsxResult | DuckDbLoadCsvResult | undefined> {
  signal?.throwIfAborted();
  const { owner, current } = await _claimCachedWorkbook(row);
  signal?.throwIfAborted();
  if (!current?.sourceBytes || current.parseOptions?.type !== "xlsx") {
    return undefined;
  }
  const file = new File(
    [current.sourceBytes],
    current.sourceFileName ?? `${current.datasetId}.xlsx`,
    { type: current.sourceBytes.type },
  );
  const source = {
    kind: "xlsx" as const,
    file,
    options: current.parseOptions,
  };
  return runBackgroundParquetTranscoding({
    datasetId: current.datasetId,
    workspaceId: current.workspaceId,
    userId: current.userId,
    lease,
    signal,
    source: {
      ...source,
      owner,
      prepare: () => {
        return _prepareSavedResumeSource({
          source,
          datasetId: current.datasetId,
          signal,
        });
      },
    },
  });
}

/**
 * Resumes a cached workbook import from the source captured before the lease.
 *
 * Called only by `localDatasetMutations`.
 */
export async function resumeXlsxImport({
  row,
  signal,
}: {
  row: LocalDataset;
  signal?: AbortSignal;
}): Promise<DuckDbLoadXlsxResult | DuckDbLoadCsvResult | undefined> {
  return DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: [row.datasetId],
    operation: async (lease) => {
      return _resumeOwnedWorkbook({ row, signal, lease });
    },
  });
}
