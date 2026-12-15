import { Model } from "@avandar/models";
import { where } from "@avandar/utils";
import { useMemo } from "react";
import { match } from "ts-pattern";
import { QueryColumn as QueryColumnFns } from "$/models/queries/QueryColumn/QueryColumn";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { makeQueryColumnsFromConcept } from "@/views/DataExplorerApp/makeQueryColumnsFromConcept/makeQueryColumnsFromConcept";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";

type Result = {
  /** Every column of the data source, as query columns. */
  columns: QueryColumn.T[];
  isLoading: boolean;
  /**
   * True once the selected source's columns have loaded, or when no source
   * is selected. Unlike `!isLoading`, it stays false after a failed load, so
   * a caller can tell a final column list from an incomplete one.
   */
  isReady: boolean;
};

type BuildColumnsForDataSourceOptions = {
  sourceType: QueryDataSource.TypedId["__type"] | undefined;
  sourceId: QueryDataSource.TypedId["id"] | undefined;
  conceptId: Concept.Id | undefined;
  datasetColumns: readonly DatasetColumn.T[] | undefined;
  conceptAttributes: readonly ConceptAttribute.T[] | undefined;
};

function _buildColumnsForDataSource(
  params: BuildColumnsForDataSourceOptions,
): QueryColumn.T[] {
  const { sourceType, sourceId, conceptId, datasetColumns, conceptAttributes } =
    params;
  if (!sourceId) {
    return [];
  }
  return [
    ...(sourceType === "Dataset" ? (datasetColumns ?? []) : []).map(
      (column) => {
        return QueryColumnFns.makeFromDatasetColumn(column);
      },
    ),
    // The status column waits for the attributes, so a case type's columns
    // arrive together rather than `status` first and alone.
    ...(conceptId && conceptAttributes
      ? makeQueryColumnsFromConcept({
          conceptId,
          attributes: conceptAttributes,
        })
      : []),
  ];
}

type GetSourceReadinessOptions = {
  sourceType: QueryDataSource.TypedId["__type"] | undefined;
  datasetQuery: { isSuccess: boolean } | undefined;
  isLoadingDatasetColumns: boolean;
  conceptQuery: { isSuccess: boolean } | undefined;
  isLoadingConceptAttributes: boolean;
};

function _getSourceReadiness(
  params: GetSourceReadinessOptions,
): Pick<Result, "isReady" | "isLoading"> {
  return match(params.sourceType)
    .with("Dataset", () => {
      return {
        isReady: params.datasetQuery?.isSuccess ?? false,
        isLoading: params.isLoadingDatasetColumns,
      };
    })
    .with("Concept", () => {
      return {
        isReady: params.conceptQuery?.isSuccess ?? false,
        isLoading: params.isLoadingConceptAttributes,
      };
    })
    .with(undefined, () => {
      return { isReady: true, isLoading: false };
    })
    .exhaustive();
}

/**
 * Loads every column of a data source, whether it is a Dataset or a Concept.
 * A case type's columns end with its built-in `status` column.
 *
 * Shared by the column multi-select (what the query selects) and the filter
 * panel (what the query can filter on), which are deliberately different
 * choices over the same column list.
 */
export function useQueryColumnsForDataSource(
  dataSourceId: QueryDataSource.TypedId | undefined,
): Result {
  const [datasetColumns, isLoadingDatasetColumns, datasetQuery] =
    DatasetColumnClient.useGetAll({
      ...where("dataset_id", "eq", dataSourceId?.id),
      useQueryOptions: {
        enabled: Model.isOfModelType(dataSourceId, "Dataset"),
      },
    });
  const [conceptAttributes, isLoadingConceptAttributes, conceptQuery] =
    ConceptAttributeClient.useGetAll({
      ...where("concept_id", "eq", dataSourceId?.id),
      useQueryOptions: {
        enabled: Model.isOfModelType(dataSourceId, "Concept"),
      },
    });

  const sourceType = dataSourceId?.__type;
  const sourceId = dataSourceId?.id;
  const conceptId =
    dataSourceId?.__type === "Concept" ? dataSourceId.id : undefined;
  const columns = useMemo(() => {
    return _buildColumnsForDataSource({
      sourceType,
      sourceId,
      conceptId,
      datasetColumns,
      conceptAttributes,
    });
  }, [datasetColumns, conceptAttributes, sourceType, sourceId, conceptId]);

  return {
    columns,
    ..._getSourceReadiness({
      sourceType,
      datasetQuery,
      isLoadingDatasetColumns,
      conceptQuery,
      isLoadingConceptAttributes,
    }),
  };
}
