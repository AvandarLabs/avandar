import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { PointAggregateProperties } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import { ClusterFeatureTable } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTable";
import { PAINT_PROPERTY_NAMES } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector.constants";
import { FeatureInspectorSingleView } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorSingleView";
import { HiddenColumnHelpers } from "@/views/GisApp/panels/FeatureInspector/HiddenColumnHelpers";
import { PointResultsTables } from "@/views/GisApp/panels/FeatureInspector/PointResultsTables/PointResultsTables";
import { useSeenCategoryValueNames } from "@/views/GisApp/panels/FeatureInspector/useSeenCategoryValueNames";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import { PLACE_ID_COLUMN_NAME } from "@/views/GisApp/places/withPlaceIdColumn/withPlaceIdColumn";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type {
  PlaceFeatureActionHandlers,
  PlaceFeatureTarget,
} from "@/views/GisApp/places/PlaceTool.types";
import type { PointResults } from "@/views/GisApp/useFeatureInspector";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { ReactNode, RefObject } from "react";

type Props = {
  feature: GeoJSON.Feature | undefined;
  cluster: ClusterSelection | undefined;
  mapRef: RefObject<MapLibreMap | undefined>;

  /** Opens the single-feature view for one row of the cluster table. */
  onRowClick: (feature: GeoJSON.Feature) => void;

  /** Returns from a drilled-into feature to its originating table. */
  onBackToTable: () => void;

  /** The layer the feature or cluster came from, source of its popup config. */
  layer: MapLayer.T | undefined;

  /** The points sharing a click, kept while one of them is open. */
  pointResults?: PointResults;

  /** Per layer, the property that holds a category its query computed. */
  categoryValueNames: ReadonlyMap<MapLayer.Id, string>;

  /**
   * Returns to the feature list this drawer replaced. Set while a list is
   * open, since the two share the drawer slot under the map.
   */
  onBackToList?: () => void;

  /**
   * Edit, Move, and Delete for places; omitted where places cannot be
   * edited.
   */
  placeActions?: PlaceFeatureActionHandlers;
};

/**
 * What a query computes for a boundary or a grid cell, such as why its value
 * is suppressed. A popup's list of columns cannot name these, so the drawer
 * shows them whatever the list says.
 */
const COMPUTED_PROPERTY_NAMES: readonly string[] = [
  MapLayerSpatialFeatureProperties.boundaryKey,
  MapLayerSpatialFeatureProperties.boundaryName,
  MapLayerSpatialFeatureProperties.contributorCount,
  MapLayerSpatialFeatureProperties.featureId,
  MapLayerSpatialFeatureProperties.state,
  MapLayerSpatialFeatureProperties.value,
];

/**
 * The names a feature may show: the layer's popup fields and what its query
 * computed. An open drawer keeps the feature it was opened with, so the
 * feature can still have a field that the author has since removed.
 */
function _getShownNames(
  options: Readonly<{
    layer: MapLayer.T;
    properties: Record<string, unknown>;
  }>,
): ReadonlySet<string> | "all" {
  const popupColumnNames = MapLayer.toPopupColumnNames(options.layer);
  // A buffer ring's one property is its source's label, and the ring's own
  // popup cannot list that column, so a ring shows every property it carries.
  if (
    popupColumnNames === "all" ||
    options.layer.geoBinding?.type === "bufferOfLayer"
  ) {
    return "all";
  }
  // A source column can also be called `point_count`. Only a cell that DuckDB
  // counted has the abbreviated count beside it.
  const isCountedCell =
    PointAggregateProperties.abbreviated in options.properties;
  return new Set([
    ...popupColumnNames,
    ...COMPUTED_PROPERTY_NAMES,
    ...(isCountedCell ? [PointAggregateProperties.pointCount] : []),
  ]);
}

/**
 * Drops the properties only paint reads and every field the popup does not
 * show. Without a layer, only the paint properties are known.
 */
function _filterPopupProperties(
  options: Readonly<{
    layer: MapLayer.T | undefined;
    properties: Record<string, unknown>;
    seenCategoryNames: ReadonlySet<string>;
  }>,
): Record<string, unknown> {
  const { layer, properties, seenCategoryNames } = options;
  const shownNames = layer ? _getShownNames({ layer, properties }) : "all";
  return Object.fromEntries(
    Object.entries(properties).filter(([key]) => {
      return (
        !PAINT_PROPERTY_NAMES.has(key) &&
        !seenCategoryNames.has(key) &&
        (shownNames === "all" || shownNames.has(key))
      );
    }),
  );
}

/**
 * The clicked place and the fields it shows. A place's `place_id` only
 * identifies the row for Edit, Move, and Delete, so it is never shown under
 * any name.
 * `visibleProperties` leaves out what the popup should not show, while
 * `properties` stays intact for the popup link and place actions.
 */
function _getPlaceView(
  options: Readonly<{
    layer: MapLayer.T | undefined;
    properties: Record<string, unknown>;
    placeActions?: PlaceFeatureActionHandlers;
    seenCategoryNames: ReadonlySet<string>;
  }>,
): {
  placeTarget: PlaceFeatureTarget | undefined;
  visibleProperties: Record<string, unknown>;
} {
  const { layer, properties, seenCategoryNames } = options;
  const visibleProperties = _filterPopupProperties({
    layer,
    properties,
    seenCategoryNames,
  });
  const datasetId = getPlacesLayerDatasetId(
    layer,
    options.placeActions?.placesDatasetIds ??
      HiddenColumnHelpers.NO_PLACES_DATASETS,
  );
  if (!layer || !datasetId) {
    return { placeTarget: undefined, visibleProperties };
  }
  const placeId = properties[PLACE_ID_COLUMN_NAME];
  const placeIdNames = HiddenColumnHelpers.getPlaceIdNamesFromLayer(layer);
  return {
    placeTarget:
      typeof placeId === "string" ? { datasetId, placeId } : undefined,
    visibleProperties: Object.fromEntries(
      Object.entries(visibleProperties).filter(([key]) => {
        return !placeIdNames.includes(key);
      }),
    ),
  };
}

/**
 * The open feature's fields, the columns a cluster's table leaves out, and
 * the category names the grouped tables must hide.
 */
function useInspectorFields({
  feature,
  layer,
  placeActions,
  categoryValueNames,
}: Readonly<
  Pick<Props, "feature" | "layer" | "placeActions" | "categoryValueNames">
>): ReturnType<typeof _getPlaceView> & {
  properties: Record<string, unknown>;
  hiddenColumnNames: string[] | undefined;
  seenCategoryNames: ReadonlySet<string>;
} {
  const seenCategoryNames = useSeenCategoryValueNames(categoryValueNames);
  const properties: Record<string, unknown> = feature?.properties ?? {};
  return {
    ..._getPlaceView({ layer, placeActions, properties, seenCategoryNames }),
    properties,
    seenCategoryNames,
    hiddenColumnNames: HiddenColumnHelpers.getHiddenColumnNamesFromLayer({
      layer,
      placeActions,
      seenCategoryNames,
    }),
  };
}

/**
 * The body `FeatureInspector` shows under its heading: a cluster's table, the
 * tables of points sharing a click, or one feature's fields.
 */
export function InspectorContent({
  feature,
  cluster,
  pointResults,
  layer,
  mapRef,
  onRowClick,
  placeActions,
  categoryValueNames,
  ...navigation
}: Readonly<Props>): ReactNode {
  const { hiddenColumnNames, seenCategoryNames, ...detailFields } =
    useInspectorFields({ feature, layer, placeActions, categoryValueNames });
  if (feature === undefined && cluster !== undefined) {
    return (
      <ClusterFeatureTable
        cluster={cluster}
        layer={layer}
        mapRef={mapRef}
        onRowClick={onRowClick}
        hiddenColumnNames={hiddenColumnNames}
      />
    );
  }
  if (feature === undefined && pointResults !== undefined) {
    return (
      <PointResultsTables
        results={pointResults}
        placeActions={placeActions}
        seenCategoryNames={seenCategoryNames}
      />
    );
  }
  const hasTable = cluster !== undefined || pointResults !== undefined;
  return (
    <FeatureInspectorSingleView
      {...navigation}
      onBackToList={navigation.onBackToList}
      {...detailFields}
      showBackToTable={hasTable && feature !== undefined}
      action={layer?.popup?.action}
      placeActions={placeActions}
    />
  );
}
