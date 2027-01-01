import { Model } from "@avandar/models";
import { isDefined, isNonNullish } from "@avandar/utils";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

/**
 * The datasets with verified location settings, each mapped to its
 * `location_match` column: the column that says how closely each row's
 * address matched. Decides which layers spread stacked points by default.
 */
export type LocatedDatasets = ReadonlyMap<Dataset.Id, DatasetColumn.Id>;

/**
 * The dataset a layer reads, or `undefined` when its source is not one. Use
 * it to look a layer up among the located datasets.
 */
export function getLayerSourceDatasetId(
  layer: MapLayer.T,
): Dataset.Id | undefined {
  const source = layer.source.dataSource;
  return source && Model.isOfModelType(source, "Dataset")
    ? source.id
    : undefined;
}

/**
 * Each dataset the layers read, once, in an order that does not depend on
 * the order of the layers. Use it to read location settings per dataset.
 */
export function getSourceDatasetIdsFromLayers(
  layers: readonly MapLayer.T[],
): Dataset.Id[] {
  return Array.from(
    new Set(layers.map(getLayerSourceDatasetId).filter(isDefined)),
  ).toSorted((leftId, rightId) => {
    return leftId.localeCompare(rightId);
  });
}

/**
 * The located datasets among verified location settings. `null` (no settings)
 * and `undefined` (not verified) both count as not located. Only pass
 * settings that an authorized read has just verified.
 */
export function makeLocatedDatasetsFromBindings(
  bindings: ReadonlyArray<DatasetGeocodingBinding.T | null | undefined>,
): Map<Dataset.Id, DatasetColumn.Id> {
  return new Map(
    bindings.filter(isNonNullish).map((binding) => {
      return [binding.datasetId, binding.matchColumnId] as const;
    }),
  );
}
