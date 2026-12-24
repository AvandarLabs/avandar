import { isDefined } from "@avandar/utils";
import { match } from "ts-pattern";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

/**
 * The query column ids a binding reads a location from. Publishing a map and
 * showing a read-only popup use it to keep a location column private.
 */
export function getBoundLocationColumnIdsFromLayer(
  layer: MapLayer.T,
): QueryColumn.Id[] {
  const binding = layer.geoBinding;
  const pointBinding =
    binding?.type === "binPointsToGrid" ||
    binding?.type === "aggregatePointsToBoundaries"
      ? binding.points
      : binding;
  return match(pointBinding)
    .with({ type: "geometryColumn" }, ({ column }) => {
      return [column];
    })
    .with({ type: "latLngColumns" }, ({ latitude, longitude }) => {
      return [latitude, longitude].filter(isDefined);
    })
    .with(
      { type: "joinToBoundaries" },
      { type: "bufferOfLayer" },
      undefined,
      () => {
        return [];
      },
    )
    .exhaustive();
}
