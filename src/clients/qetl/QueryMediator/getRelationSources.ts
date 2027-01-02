import {
  makeBucketRecord,
  makeIdLookupRecord,
  objectKeys,
  promiseFlatMap,
  prop,
  where,
} from "@avandar/utils";
import { coversColumns } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { CsvFileDatasetClient } from "@/clients/datasets/source-datasets/CsvFileDatasetClient";
import { GoogleSheetsDatasetClient } from "@/clients/datasets/source-datasets/GoogleSheetsDatasetClient";
import { OpenDataDatasetClient } from "@/clients/datasets/source-datasets/OpenDataDatasetClient";
import { PdfFileDatasetClient } from "@/clients/datasets/source-datasets/PdfFileDatasetClient";
import { PostgresTableDatasetClient } from "@/clients/datasets/source-datasets/PostgresTableDatasetClient";
import { syncCachedVirtualDatasetRecords } from "@/clients/datasets/source-datasets/syncCachedVirtualDatasetRecords/syncCachedVirtualDatasetRecords";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { XlsxFileDatasetClient } from "@/clients/datasets/source-datasets/XlsxFileDatasetClient";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getRelationFreshnessNow } from "@/clients/qetl/RelationCache/getRelationFreshnessNow/getRelationFreshnessNow";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type {
  DatasetsById,
  DatasetsBySourceType,
  RelationSource,
  VirtualDatasetSnapshot,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

type SourceRecordReaderOptions = {
  freshVirtualRecordsByDatasetId?: Map<Dataset.Id, VirtualDataset.T>;
  ids: readonly Dataset.Id[];
  datasetsById: DatasetsById;
};

/**
 * Whether the view loaded for a dataset was built with the projection the
 * query needs.
 */
function _isProjectionCurrent({
  datasetId,
  projectionKeyByDatasetId,
}: {
  datasetId: Dataset.Id;
  projectionKeyByDatasetId: Readonly<Record<string, string>> | undefined;
}): boolean {
  const projectionKey = projectionKeyByDatasetId?.[datasetId];
  return (
    projectionKey === undefined ||
    QueryableRelationColumns.isProjectionCurrent({ datasetId, projectionKey })
  );
}

/**
 * Returns the query's dependencies that the queryable tier cannot serve:
 * missing from DuckDB, present but too narrow for `neededByDatasetId`,
 * present but stale, so a live source's rows are acquired again, or present
 * but built with another projection than `projectionKeyByDatasetId` names,
 * so a changed rename, cast, or conversion rebuilds the view.
 *
 * A present table with no sidecar entry, such as one an upload's transcode
 * loaded outside this recorder, is treated as `"all"` built with no
 * projection: it is served only while its dataset needs no renames, casts,
 * or conversions. A caller that passes no projection keys, such as a
 * `stored` session, never compares them.
 */
export async function probeRelationCache(
  queryDependencies: readonly Dataset.Id[],
  neededByDatasetId: Readonly<Record<string, readonly string[] | "all">> = {},
  projectionKeyByDatasetId?: Readonly<Record<string, string>>,
): Promise<Dataset.Id[]> {
  if (queryDependencies.length === 0) {
    return [];
  }
  const inMemoryRelationIds = await DuckDbClient.getTableOrViewNames();
  const inMemoryRelationIdSet = new Set(inMemoryRelationIds);
  const freshnessNow = getRelationFreshnessNow();
  return queryDependencies.filter((datasetId) => {
    if (
      !inMemoryRelationIdSet.has(datasetId) ||
      QueryableRelationColumns.isStale({ datasetId, now: freshnessNow }) ||
      !_isProjectionCurrent({ datasetId, projectionKeyByDatasetId })
    ) {
      return true;
    }
    const loaded = QueryableRelationColumns.getColumns(datasetId) ?? "all";
    const needed = neededByDatasetId[datasetId] ?? "all";
    return !coversColumns(loaded, needed);
  });
}

async function _getCsvExtractors(
  options: Readonly<SourceRecordReaderOptions>,
): Promise<RelationSource[]> {
  const sources = await CsvFileDatasetClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", options.ids));
  return sources.map((sourceDataset) => {
    return {
      dataset: options.datasetsById[sourceDataset.datasetId]!,
      sourceType: "csv_file",
      sourceDataset,
    };
  });
}

async function _getXlsxExtractors(
  options: Readonly<SourceRecordReaderOptions>,
): Promise<RelationSource[]> {
  const sources = await XlsxFileDatasetClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", options.ids));
  return sources.map((sourceDataset) => {
    return {
      dataset: options.datasetsById[sourceDataset.datasetId]!,
      sourceType: "xlsx_file",
      sourceDataset,
    };
  });
}

async function _getPdfExtractors(
  options: Readonly<SourceRecordReaderOptions>,
): Promise<RelationSource[]> {
  const sources = await PdfFileDatasetClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", options.ids));
  return sources.map((sourceDataset) => {
    return {
      dataset: options.datasetsById[sourceDataset.datasetId]!,
      sourceType: "pdf_file",
      sourceDataset,
    };
  });
}

async function _readFreshVirtualSources({
  ids,
  fresh,
}: Readonly<{
  ids: readonly Dataset.Id[];
  fresh: Map<Dataset.Id, VirtualDataset.T>;
}>): Promise<VirtualDataset.T[]> {
  const missingIds = ids.filter((id) => {
    return !fresh.has(id);
  });
  if (missingIds.length > 0) {
    const fetched = await VirtualDatasetClient.getAll(
      where("dataset_id", "in", missingIds),
    );
    fetched.forEach((record) => {
      fresh.set(record.datasetId, record);
    });
    syncCachedVirtualDatasetRecords(AvaQueryClient, fetched);
  }
  const sources = ids.flatMap((id) => {
    const record = fresh.get(id);
    return record ? [record] : [];
  });
  if (
    ids.length > 1 &&
    sources.length > 0 &&
    VirtualDatasetClient.QueryKeys?.getAll
  ) {
    AvaQueryClient.setQueryData(
      VirtualDatasetClient.QueryKeys.getAll(where("dataset_id", "in", ids)),
      sources,
    );
  }
  return sources;
}

async function _getVirtualExtractors(
  options: Readonly<SourceRecordReaderOptions>,
): Promise<RelationSource[]> {
  const sources =
    options.freshVirtualRecordsByDatasetId !== undefined
      ? await _readFreshVirtualSources({
          ids: options.ids,
          fresh: options.freshVirtualRecordsByDatasetId,
        })
      : await VirtualDatasetClient.withCache(AvaQueryClient)
          .withEnsureQueryData()
          .getAll(where("dataset_id", "in", options.ids));
  return sources.map((sourceDataset) => {
    return {
      dataset: options.datasetsById[sourceDataset.datasetId]!,
      sourceType: "virtual",
      sourceDataset,
    };
  });
}

async function _getOpenDataExtractors(
  options: Readonly<SourceRecordReaderOptions>,
): Promise<RelationSource[]> {
  const sources = await OpenDataDatasetClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", options.ids));
  return sources.map((sourceDataset) => {
    return {
      dataset: options.datasetsById[sourceDataset.datasetId]!,
      sourceType: "open_data",
      sourceDataset,
    };
  });
}

/**
 * Returns Google Sheets source records paired with their datasets.
 * Used by `_EXTRACTOR_READER_BY_SOURCE_TYPE` to resolve Google Sheets sources.
 */
async function _getGoogleSheetsExtractors(
  options: Readonly<SourceRecordReaderOptions>,
): Promise<RelationSource[]> {
  const sources = await GoogleSheetsDatasetClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", options.ids));
  return sources.map((sourceDataset) => {
    return {
      dataset: options.datasetsById[sourceDataset.datasetId]!,
      sourceType: "google_sheets",
      sourceDataset,
    };
  });
}

/**
 * Pairs `postgres_table` datasets with their stored connection/schema/table.
 */
async function _getPostgresTableExtractors(
  options: Readonly<SourceRecordReaderOptions>,
): Promise<RelationSource[]> {
  const sources = await PostgresTableDatasetClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", options.ids));
  return sources.map((sourceDataset) => {
    return {
      dataset: options.datasetsById[sourceDataset.datasetId]!,
      sourceType: "postgres_table",
      sourceDataset,
    };
  });
}

/**
 * The source-record reader for each dataset source type.
 *
 * A `Record` keyed by the source-type union rather than a `match`, which keeps
 * the exhaustiveness the `match` gave (adding a source type fails to compile
 * here until it has an entry) while making a new source one entry instead of a
 * new branch. The readers stay separate because each pairs its own literal
 * source type with its own source-record type, and `RelationSource` is a
 * discriminated union over exactly that pairing: one generic reader would admit
 * mismatched combinations the union forbids.
 */
const _EXTRACTOR_READER_BY_SOURCE_TYPE: Record<
  Dataset.T["sourceType"],
  (options: Readonly<SourceRecordReaderOptions>) => Promise<RelationSource[]>
> = {
  csv_file: _getCsvExtractors,
  xlsx_file: _getXlsxExtractors,
  pdf_file: _getPdfExtractors,
  virtual: _getVirtualExtractors,
  open_data: _getOpenDataExtractors,
  google_sheets: _getGoogleSheetsExtractors,
  postgres_table: _getPostgresTableExtractors,
};

async function _getExtractorsForSourceType(
  options: Readonly<{
    sourceType: Dataset.T["sourceType"];
    datasetsBySourceType: DatasetsBySourceType;
    datasetsById: DatasetsById;
    freshVirtualRecordsByDatasetId?: Map<Dataset.Id, VirtualDataset.T>;
  }>,
): Promise<RelationSource[]> {
  return await _EXTRACTOR_READER_BY_SOURCE_TYPE[options.sourceType]({
    ids: options.datasetsBySourceType[options.sourceType].map(prop("id")),
    datasetsById: options.datasetsById,
    freshVirtualRecordsByDatasetId: options.freshVirtualRecordsByDatasetId,
  });
}

function _getSnapshotDataset({
  snapshot,
  id,
}: Readonly<{
  snapshot: Readonly<VirtualDatasetSnapshot>;
  id: Dataset.Id;
}>): Dataset.T {
  const dataset = snapshot.datasetsById.get(id);
  if (
    !dataset ||
    dataset.id !== id ||
    dataset.workspaceId !== snapshot.workspaceId
  ) {
    throw new Error("The dataset is outside the verified snapshot");
  }
  return dataset;
}

/** Resolves each relation to the source record that says how to fetch it. */
export async function getRelationSources(
  relation: readonly Dataset.Id[],
  options: Readonly<{
    freshVirtualRecordsByDatasetId?: Map<Dataset.Id, VirtualDataset.T>;
    virtualDatasetSnapshot?: Readonly<VirtualDatasetSnapshot>;
  }> = {},
): Promise<RelationSource[]> {
  const snapshot = options.virtualDatasetSnapshot;
  const datasets = snapshot
    ? relation.map((id) => {
        return _getSnapshotDataset({ snapshot, id });
      })
    : await DatasetClient.withCache(AvaQueryClient)
        .withEnsureQueryData()
        .getAll(where("id", "in", relation));
  const datasetsById = makeIdLookupRecord(datasets);
  const datasetsBySourceType = makeBucketRecord(datasets, {
    key: "sourceType",
  });
  return promiseFlatMap(objectKeys(datasetsBySourceType), (sourceType) => {
    if (sourceType === "virtual" && snapshot) {
      return datasetsBySourceType.virtual.map((dataset) => {
        const sourceDataset = snapshot.definitionsById.get(dataset.id);
        if (
          !sourceDataset ||
          sourceDataset.datasetId !== dataset.id ||
          sourceDataset.workspaceId !== snapshot.workspaceId
        ) {
          throw new Error(
            "The virtual source is outside the verified snapshot",
          );
        }
        return { dataset, sourceDataset, sourceType: "virtual" as const };
      });
    }
    return _getExtractorsForSourceType({
      sourceType,
      datasetsBySourceType,
      datasetsById,
      freshVirtualRecordsByDatasetId: options.freshVirtualRecordsByDatasetId,
    });
  });
}
