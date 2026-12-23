import { useLingui } from "@lingui/react/macro";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { PointAggregateProperties } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import { CanvasDrawer } from "@/components/CanvasDrawer/CanvasDrawer";
import { ClusterFeatureTable } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTable";
import { FeatureInspectorHeader } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorHeader/FeatureInspectorHeader";
import { FeatureInspectorSingleView } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorSingleView";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import {
  getPlaceIdColumns,
  PLACE_ID_COLUMN_NAME,
} from "@/views/GisApp/places/withPlaceIdColumn/withPlaceIdColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type {
  PlaceFeatureActionHandlers,
  PlaceFeatureTarget,
} from "@/views/GisApp/places/PlaceTool.types";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { ReactNode, RefObject } from "react";

const FEATURE_DRAWER_REGION_ID = "gis-feature-drawer-region";
const FEATURE_DRAWER_TITLE_ID = "gis-feature-drawer-title";
const NO_PLACES_DATASETS: ReadonlySet<Dataset.Id> = new Set();

type Props = {
  opened: boolean;
  onClose: () => void;
  feature: GeoJSON.Feature | undefined;
  cluster: ClusterSelection | undefined;
  canvasRef: RefObject<HTMLElement | null>;
  mapRef: RefObject<MapLibreMap | undefined>;

  /** Opens the single-feature view for one row of the cluster table. */
  onRowClick: (feature: GeoJSON.Feature) => void;

  /** Returns from a drilled-into feature to its originating cluster table. */
  onBackToTable: () => void;

  /** The layer the feature or cluster came from, source of its popup config. */
  layer: MapLayer.T | undefined;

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
  if (popupColumnNames === "all") {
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
 * Internal properties the drawer never shows, under any layer. Each copies a
 * source column or repeats a value the map already formats, so showing it
 * would repeat a field or expose a column the popup leaves out. Read only by
 * `_filterPopupProperties`.
 */
const ALWAYS_HIDDEN_PROPERTY_NAMES: ReadonlySet<string> = new Set([
  MapLayerSpatialFeatureProperties.denominator,
  MapLayerSpatialFeatureProperties.disputedStatus,
  PointAggregateProperties.abbreviated,
]);

/**
 * Drops the internal properties the drawer never shows, the keys only paint
 * reads, and every field the popup does not show.
 */
function _filterPopupProperties(
  options: Readonly<{
    layer: MapLayer.T | undefined;
    properties: Record<string, unknown>;
    categoryValueNames: ReadonlyMap<MapLayer.Id, string>;
  }>,
): Record<string, unknown> {
  const { layer, properties, categoryValueNames } = options;
  const visibleEntries = Object.entries(properties).filter(([key]) => {
    return !ALWAYS_HIDDEN_PROPERTY_NAMES.has(key);
  });
  if (!layer) {
    return Object.fromEntries(visibleEntries);
  }
  const hiddenKeys = new Set([
    MapLayerSpatialFeatureProperties.classIndex,
    categoryValueNames.get(layer.id),
  ]);
  const shownNames = _getShownNames({ layer, properties });
  return Object.fromEntries(
    visibleEntries.filter(([key]) => {
      return (
        !hiddenKeys.has(key) && (shownNames === "all" || shownNames.has(key))
      );
    }),
  );
}

/** Every name a places layer gives its internal `place_id`. */
function _getPlaceIdNames(layer: MapLayer.T): readonly string[] {
  return [
    ...new Set([
      PLACE_ID_COLUMN_NAME,
      ...getPlaceIdColumns(layer).map(QueryColumn.getDerivedColumnName),
    ]),
  ];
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
    categoryValueNames: ReadonlyMap<MapLayer.Id, string>;
  }>,
): {
  placeTarget: PlaceFeatureTarget | undefined;
  visibleProperties: Record<string, unknown>;
} {
  const { layer, properties, categoryValueNames } = options;
  const visibleProperties = _filterPopupProperties({
    layer,
    properties,
    categoryValueNames,
  });
  const datasetId = getPlacesLayerDatasetId(
    layer,
    options.placeActions?.placesDatasetIds ?? NO_PLACES_DATASETS,
  );
  if (!layer || !datasetId) {
    return { placeTarget: undefined, visibleProperties };
  }
  const placeId = properties[PLACE_ID_COLUMN_NAME];
  const placeIdNames = _getPlaceIdNames(layer);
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

function _getHiddenClusterColumns({
  layer,
  placeActions,
}: Readonly<{
  layer: MapLayer.T | undefined;
  placeActions: PlaceFeatureActionHandlers | undefined;
}>): readonly string[] | undefined {
  const datasetId = getPlacesLayerDatasetId(
    layer,
    placeActions?.placesDatasetIds ?? NO_PLACES_DATASETS,
  );
  return layer && datasetId ? _getPlaceIdNames(layer) : undefined;
}

/**
 * Shows a cluster's member features as a table, or one selected feature's
 * fields. A feature reached by drilling into the table can return to it, and
 * one opened over a feature list can return to the list.
 */
export function FeatureInspector(props: Readonly<Props>): ReactNode {
  const { feature, cluster, layer, placeActions } = props;
  const { t } = useLingui();
  const properties: Record<string, unknown> = feature?.properties ?? {};
  const placeView = _getPlaceView({ ...props, properties });
  const showTable = cluster !== undefined && feature === undefined;
  const title = showTable
    ? t`Features in cluster (${cluster.pointCount})`
    : t`Feature`;
  const hiddenColumnNames = _getHiddenClusterColumns({ layer, placeActions });

  return (
    <CanvasDrawer opened={props.opened} canvasRef={props.canvasRef}>
      <CanvasDrawer.ResizeHandle />
      <CanvasDrawer.Body regionId={FEATURE_DRAWER_REGION_ID}>
        <div role="region" aria-labelledby={FEATURE_DRAWER_TITLE_ID}>
          <FeatureInspectorHeader
            onClose={props.onClose}
            titleId={FEATURE_DRAWER_TITLE_ID}
            title={title}
          />
          {showTable && cluster ? (
            <ClusterFeatureTable
              cluster={cluster}
              layer={layer}
              mapRef={props.mapRef}
              onRowClick={props.onRowClick}
              hiddenColumnNames={hiddenColumnNames}
            />
          ) : (
            <FeatureInspectorSingleView
              showBackToTable={cluster !== undefined && feature !== undefined}
              onBackToTable={props.onBackToTable}
              onBackToList={props.onBackToList}
              visibleProperties={placeView.visibleProperties}
              properties={properties}
              action={layer?.popup?.action}
              placeTarget={placeView.placeTarget}
              placeActions={placeActions}
            />
          )}
        </div>
      </CanvasDrawer.Body>
    </CanvasDrawer>
  );
}
