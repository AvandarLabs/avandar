import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getQueryLayersFromMapLayers } from "@/views/GisApp/layers/getQueryLayersFromMapLayers/getQueryLayersFromMapLayers";
import { ClusterFeatureTableBody } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTableBody";
import { CLUSTER_LEAVES_PAGE_SIZE } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/useClusterLeavesPage/useClusterLeavesPage";
import { PAINT_PROPERTY_NAMES } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector.constants";
import { getHiddenColumnNamesFromLayer } from "@/views/GisApp/panels/FeatureInspector/hiddenColumnHelpers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { PlaceFeatureActionHandlers } from "@/views/GisApp/places/PlaceTool.types";
import type { PointResults } from "@/views/GisApp/useFeatureInspector";
import type { ReactNode } from "react";

type Props = {
  group: PointResults["groups"][number];
  results: PointResults;
  placeActions: PlaceFeatureActionHandlers | undefined;
  seenCategoryNames: ReadonlySet<string>;
};

/**
 * The columns an all-fields layer is drawn from. Its features keep them as
 * geometry rather than as properties, so a table has nothing to show there.
 */
function _getCoordinateColumnNames(layer: MapLayer.T): string[] {
  const binding = layer.geoBinding;
  if (layer.popup.columnIds !== "all" || !binding) {
    return [];
  }
  const ids =
    binding.type === "latLngColumns"
      ? [binding.latitude, binding.longitude]
      : binding.type === "geometryColumn"
        ? [binding.column]
        : [];
  return layer.source.queryColumns
    .filter((column) => {
      return ids.includes(column.id);
    })
    .map(QueryColumn.getDerivedColumnName);
}

/**
 * One layer's heading and current page of rows, as `PointResultsTables`
 * stacks them.
 */
export function PointResultsGroup(props: Readonly<Props>): ReactNode {
  const { group, results, placeActions, seenCategoryNames } = props;
  const { layer, features, page } = group;
  const { t } = useLingui();
  const layerName = layer.name;
  const count = features.length;
  const label = t`${layerName} (${count})`;
  const firstRow = (page - 1) * CLUSTER_LEAVES_PAGE_SIZE;
  // The layer as its query ran it, which names every column "all fields"
  // covers.
  const queryLayer = getQueryLayersFromMapLayers([layer])[0]!;
  return (
    <Stack role="group" aria-label={label} gap={0}>
      <Text fw={600} size="sm" px="sm">
        {label}
      </Text>
      <ClusterFeatureTableBody
        layer={queryLayer}
        leaves={features.slice(firstRow, firstRow + CLUSTER_LEAVES_PAGE_SIZE)}
        page={page}
        totalPages={Math.ceil(count / CLUSTER_LEAVES_PAGE_SIZE)}
        onPageChange={(nextPage) => {
          results.onPageChange({ layerId: layer.id, page: nextPage });
        }}
        onRowClick={(feature) => {
          results.onView({ layerId: layer.id, feature });
        }}
        hiddenColumnNames={[
          ...PAINT_PROPERTY_NAMES,
          ..._getCoordinateColumnNames(queryLayer),
          ...(getHiddenColumnNamesFromLayer({
            layer: queryLayer,
            placeActions,
            seenCategoryNames,
          }) ?? []),
        ]}
      />
    </Stack>
  );
}
