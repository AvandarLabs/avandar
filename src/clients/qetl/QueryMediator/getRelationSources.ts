import {
  makeBucketRecord,
  makeIdLookupRecord,
  objectKeys,
  promiseFlatMap,
  promiseMap,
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
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { XlsxFileDatasetClient } from "@/clients/datasets/source-datasets/XlsxFileDatasetClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { validateVirtualLocationSources } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";
import { getRelationFreshnessNow } from "@/clients/qetl/RelationCache/getRelationFreshnessNow/getRelationFreshnessNow";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DatasetsById,
  DatasetsBySourceType,
  RelationSource,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { VirtualHitCheck } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";

type SourceRecordReaderOptions = {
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
  const locationTicket = QueryableRelationColumns.getLocationTicket(datasetId);
  if (
    locationTicket !== undefined &&
    !LocationReadScope.isCurrent(locationTicket)
  ) {
    return false;
  }
  const projectionKey = projectionKeyByDatasetId?.[datasetId];
  if (projectionKey === undefined) {
    return !QueryableRelationColumns.isLocationScoped(datasetId);
  }
  return QueryableRelationColumns.isProjectionCurrent({
    datasetId,
    projectionKey,
  });
}

type QueryableViewProbe = Readonly<{
  freshnessNow: number;
  loadedIds: ReadonlySet<string>;
  neededByDatasetId: Readonly<Record<string, readonly string[] | "all">>;
  projectionKeyByDatasetId: Readonly<Record<string, string>> | undefined;
}>;

function _hasUsableView(
  options: QueryableViewProbe & Readonly<{ datasetId: Dataset.Id }>,
): boolean {
  const { datasetId, freshnessNow, loadedIds, projectionKeyByDatasetId } =
    options;
  const isInvalid =
    DatasetDuckDbCoordinator.isDatasetDuckDbTableInvalid(datasetId);
  const isActiveValidPublicSnapshot =
    DatasetDuckDbCoordinator.hasActivePublicSnapshotOwner(datasetId) &&
    !isInvalid;
  if (
    !loadedIds.has(datasetId) ||
    isInvalid ||
    (!isActiveValidPublicSnapshot &&
      QueryableRelationColumns.isReloadRequired(datasetId)) ||
    QueryableRelationColumns.isStale({ datasetId, now: freshnessNow }) ||
    (!isActiveValidPublicSnapshot &&
      !_isProjectionCurrent({ datasetId, projectionKeyByDatasetId }))
  ) {
    return false;
  }
  return coversColumns(
    QueryableRelationColumns.getColumns(datasetId) ?? "all",
    options.neededByDatasetId[datasetId] ?? "all",
  );
}

/**
 * The virtual datasets among `datasetIds` whose loaded rows were read from
 * location sources that have changed, or that they do not name.
 */
async function _getObsoleteVirtualIds(
  options: Readonly<{
    check: VirtualHitCheck;
    datasetIds: readonly Dataset.Id[];
  }>,
): Promise<ReadonlySet<Dataset.Id>> {
  const { check, datasetIds } = options;
  const virtualIds = datasetIds.filter((datasetId) => {
    return (
      check.virtualDatasetIds.has(datasetId) ||
      QueryableRelationColumns.getVirtualSources(datasetId) !== undefined
    );
  });
  const results = await promiseMap(virtualIds, (datasetId) => {
    return validateVirtualLocationSources({
      sources: QueryableRelationColumns.getVirtualSources(datasetId),
      readCurrent: check.readCurrent,
    });
  });
  return new Set(
    virtualIds.filter((_datasetId, index) => {
      return results[index] === "miss";
    }),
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
 * or conversions. Omitting a dataset's projection key skips comparison for
 * non-location views, but still forces a miss against location-scoped views
 * unless an active valid public snapshot owns the table.
 *
 * With a `virtualHitCheck`, a virtual dataset's view is served only while the
 * location sources behind its rows are unchanged. Other datasets skip it.
 */
export async function probeRelationCache(
  queryDependencies: readonly Dataset.Id[],
  neededByDatasetId: Readonly<Record<string, readonly string[] | "all">> = {},
  projectionKeyByDatasetId?: Readonly<Record<string, string>>,
  virtualHitCheck?: VirtualHitCheck,
): Promise<Dataset.Id[]> {
  if (queryDependencies.length === 0) {
    return [];
  }
  const probe = {
    freshnessNow: getRelationFreshnessNow(),
    loadedIds: new Set(await DuckDbClient.getTableOrViewNames()),
    neededByDatasetId,
    projectionKeyByDatasetId,
  };
  const usableIds = new Set(
    queryDependencies.filter((datasetId) => {
      return _hasUsableView({ ...probe, datasetId });
    }),
  );
  const obsoleteVirtualIds =
    virtualHitCheck === undefined
      ? new Set<Dataset.Id>()
      : await _getObsoleteVirtualIds({
          check: virtualHitCheck,
          datasetIds: [...usableIds],
        });
  return queryDependencies.filter((datasetId) => {
    return !usableIds.has(datasetId) || obsoleteVirtualIds.has(datasetId);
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

async function _getVirtualExtractors(
  options: Readonly<SourceRecordReaderOptions>,
): Promise<RelationSource[]> {
  const sources = await VirtualDatasetClient.withCache(AvaQueryClient)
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
  }>,
): Promise<RelationSource[]> {
  const ids = options.datasetsBySourceType[options.sourceType].map(prop("id"));
  return await LocationReadScope.runRefusableRead({
    datasetIds: ids,
    read: () => {
      return _EXTRACTOR_READER_BY_SOURCE_TYPE[options.sourceType]({
        ids,
        datasetsById: options.datasetsById,
      });
    },
  });
}

/**
 * Resolves each relation to the source record that says how to fetch it. A
 * request the server refuses ends location access to the datasets it named.
 */
export async function getRelationSources(
  relation: readonly Dataset.Id[],
): Promise<RelationSource[]> {
  const datasets = await LocationReadScope.runRefusableRead({
    datasetIds: relation,
    read: () => {
      return DatasetClient.withCache(AvaQueryClient)
        .withEnsureQueryData()
        .getAll(where("id", "in", relation));
    },
  });
  const datasetsById = makeIdLookupRecord(datasets);
  const datasetsBySourceType = makeBucketRecord(datasets, {
    key: "sourceType",
  });
  return promiseFlatMap(objectKeys(datasetsBySourceType), (sourceType) => {
    return _getExtractorsForSourceType({
      sourceType,
      datasetsBySourceType,
      datasetsById,
    });
  });
}
