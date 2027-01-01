import { Model } from "@avandar/models";
import { isDefined } from "@avandar/utils";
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
function _getSourceDatasetIdFromLayer(
  layer: MapLayer.T,
): Dataset.Id | undefined {
  const source = layer.source.dataSource;
  return source && Model.isOfModelType(source, "Dataset")
    ? source.id
    : undefined;
}

/**
 * Connects map layers to verified location settings so readers can resolve
 * drawing defaults and show how a point's address matched.
 */
export const LocatedDatasets = {
  /** Gets the source dataset ID when the layer reads a dataset. */
  getSourceDatasetIdFromLayer: _getSourceDatasetIdFromLayer,

  /** Lists each dataset once, sorted by ID, for location settings reads. */
  getSourceDatasetIdsFromLayers(layers: readonly MapLayer.T[]): Dataset.Id[] {
    return Array.from(
      new Set(layers.map(_getSourceDatasetIdFromLayer).filter(isDefined)),
    ).toSorted((leftId, rightId) => {
      return leftId.localeCompare(rightId);
    });
  },

  /** Indexes bindings that an authorized read has verified. */
  fromBindings(
    bindings: readonly DatasetGeocodingBinding.T[],
  ): LocatedDatasets {
    return new Map(
      bindings.map((binding) => {
        return [binding.datasetId, binding.matchColumnId] as const;
      }),
    );
  },
};
