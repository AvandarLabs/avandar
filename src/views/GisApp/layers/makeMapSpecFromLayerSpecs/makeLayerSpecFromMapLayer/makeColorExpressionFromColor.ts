import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ExpressionSpecification } from "maplibre-gl";

/** Makes color paint from flat or preclassified feature properties. */
export function makeColorExpressionFromColor(
  color: MapLayer.Color,
): string | ExpressionSpecification {
  if (color.type === "single") {
    return color.color;
  }
  const classColors =
    color.type === "graduated"
      ? color.ramp
      : color.categories.map(({ color: categoryColor }) => {
          return categoryColor;
        });
  const noDataColor = color.noData.color;
  const classPairs = classColors.flatMap((classColor, index) => {
    return [index, classColor];
  });
  const matchPairs =
    color.type === "categorical"
      ? [...classPairs, classColors.length, color.other.color]
      : classPairs;
  /* oxlint-disable-next-line avandar/no-double-assertion --
     MapLibre cannot type a dynamically spread match tuple as an expression,
     so TypeScript cannot prove the spread list is a valid
     ExpressionSpecification. */
  const classMatch = [
    "match",
    ["get", MapLayerSpatialFeatureProperties.classIndex],
    ...matchPairs,
    noDataColor,
  ] as unknown as ExpressionSpecification;
  return [
    "case",
    ["==", ["get", MapLayerSpatialFeatureProperties.state], "suppressed"],
    "#868e96",
    ["==", ["get", MapLayerSpatialFeatureProperties.state], "noData"],
    noDataColor,
    classMatch,
  ];
}
