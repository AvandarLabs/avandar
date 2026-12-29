import { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  CompileCrosswalkOptions,
  CrosswalkProblem,
} from "./compileCrosswalk.types";
import type { CrosswalkDraftLayout } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft.types";
import { prop } from "@avandar/utils";

/** The Ava types DuckDB stacks into one column, when they differ. */
const STACKABLE_TYPE_GROUPS: ReadonlyArray<ReadonlySet<AvaDataType.T>> = [
  new Set(["bigint", "double"]),
  new Set(["date", "timestamp"]),
];

/**
 * Whether two columns of one name can stack: the same type, text with
 * anything, two numbers, or a date with a timestamp. DuckDB fails the
 * whole query on any other pair, such as a date with a boolean.
 */
function _areTypesStackable({
  typeA,
  typeB,
}: {
  typeA: AvaDataType.T;
  typeB: AvaDataType.T;
}): boolean {
  return (
    typeA === typeB ||
    typeA === "varchar" ||
    typeB === "varchar" ||
    STACKABLE_TYPE_GROUPS.some((group) => {
      return group.has(typeA) && group.has(typeB);
    })
  );
}

function _hasDifferingTypes({
  dataset,
  baseline,
  readNames,
}: {
  dataset: CrosswalkLayout.Dataset;
  baseline: CrosswalkLayout.Dataset;
  readNames: ReadonlySet<string>;
}): boolean {
  const baselineTypes = new Map(
    baseline.columns.map((column) => {
      return [column.name.toLowerCase(), column.dataType] as const;
    }),
  );
  return dataset.columns.some((column) => {
    const key = column.name.toLowerCase();
    const baselineType = baselineTypes.get(key);
    return (
      readNames.has(key) &&
      baselineType !== undefined &&
      !_areTypesStackable({ typeA: column.dataType, typeB: baselineType })
    );
  });
}

function _toDatasetProblem({
  kind,
  dataset,
}: {
  kind: "columns_changed" | "column_types_differ";
  dataset: Readonly<{ id: Dataset.Id; name: string }>;
}): CrosswalkProblem {
  return { kind, datasetId: dataset.id, datasetName: dataset.name };
}

function _partitionPresentDatasets({
  datasetIds,
  datasetsById,
}: {
  datasetIds: readonly Dataset.Id[];
  datasetsById: CompileCrosswalkOptions["datasetsById"];
}): { datasets: CrosswalkLayout.Dataset[]; missing: CrosswalkProblem[] } {
  const datasets: CrosswalkLayout.Dataset[] = [];
  const missing: CrosswalkProblem[] = [];
  datasetIds.forEach((datasetId) => {
    const dataset = datasetsById.get(datasetId);
    if (dataset) {
      datasets.push(dataset);
    } else {
      missing.push(
        _toDatasetProblem({
          kind: "columns_changed",
          dataset: { id: datasetId, name: datasetId },
        }),
      );
    }
  });
  return { datasets, missing };
}

/**
 * Splits a layout's datasets into those that can be stacked and a problem for
 * each unreadable, column-changed, or type-incompatible dataset.
 */
export function splitCrosswalkDatasets(
  layout: CrosswalkDraftLayout,
  datasetsById: CompileCrosswalkOptions["datasetsById"],
  readNames: ReadonlySet<string>,
): { included: CrosswalkLayout.Dataset[]; problems: CrosswalkProblem[] } {
  const { datasets, missing } = _partitionPresentDatasets({
    datasetIds: layout.datasetIds,
    datasetsById,
  });
  const changed = datasets.filter((dataset) => {
    return CrosswalkLayout.hasColumnsChanged({
      layoutKey: layout.key,
      currentColumnNames: dataset.columns.map(prop("name")),
    });
  });
  const intact = datasets.filter((dataset) => {
    return !changed.includes(dataset);
  });
  const [baseline] = intact;
  const differing = intact.filter((dataset) => {
    return (
      baseline !== undefined &&
      _hasDifferingTypes({ dataset, baseline, readNames })
    );
  });
  return {
    included: intact.filter((dataset) => {
      return !differing.includes(dataset);
    }),
    problems: [
      ...missing,
      ...changed.map((dataset) => {
        return _toDatasetProblem({ kind: "columns_changed", dataset });
      }),
      ...differing.map((dataset) => {
        return _toDatasetProblem({ kind: "column_types_differ", dataset });
      }),
    ],
  };
}
