import { useLingui } from "@lingui/react/macro";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { PointAggregateProperties } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import { CanvasDrawer } from "@/components/CanvasDrawer/CanvasDrawer";
import { ClusterFeatureTable } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTable";
import { PAINT_PROPERTY_NAMES } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector.constants";
import { FeatureInspectorHeader } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorHeader/FeatureInspectorHeader";
import { FeatureInspectorSingleView } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorSingleView";
import { useSeenCategoryValueNames } from "@/views/GisApp/panels/FeatureInspector/useSeenCategoryValueNames";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import {
  getPlaceIdColumnsFromLayer,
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

/** Every name a places layer gives its internal `place_id`. */
function _getPlaceIdNames(layer: MapLayer.T): readonly string[] {
  return [
    ...new Set([
      PLACE_ID_COLUMN_NAME,
      ...getPlaceIdColumnsFromLayer(layer).map(
        QueryColumn.getDerivedColumnName,
      ),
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

/**
 * The names a cluster's table must leave out: a place's `place_id` and any
 * category value a query computed. `undefined` when there are none.
 */
function _getHiddenClusterColumns({
  layer,
  placeActions,
  seenCategoryNames,
}: Readonly<{
  layer: MapLayer.T | undefined;
  placeActions?: PlaceFeatureActionHandlers;
  seenCategoryNames: ReadonlySet<string>;
}>): readonly string[] | undefined {
  const datasetId = getPlacesLayerDatasetId(
    layer,
    placeActions?.placesDatasetIds ?? NO_PLACES_DATASETS,
  );
  const hiddenNames = [
    ...(layer && datasetId ? _getPlaceIdNames(layer) : []),
    ...seenCategoryNames,
  ];
  return hiddenNames.length > 0 ? hiddenNames : undefined;
}

/** The open feature's fields, and the columns a cluster's table leaves out. */
function useInspectorFields(props: Readonly<Props>): ReturnType<
  typeof _getPlaceView
> & {
  properties: Record<string, unknown>;
  hiddenColumnNames: readonly string[] | undefined;
} {
  const seenCategoryNames = useSeenCategoryValueNames(props.categoryValueNames);
  const properties: Record<string, unknown> = props.feature?.properties ?? {};
  return {
    ..._getPlaceView({ ...props, properties, seenCategoryNames }),
    properties,
    hiddenColumnNames: _getHiddenClusterColumns({
      ...props,
      seenCategoryNames,
    }),
  };
}

/**
 * Shows a cluster's member features as a table, or one selected feature's
 * fields. A feature reached by drilling into the table can return to it, and
 * one opened over a feature list can return to the list.
 */
export function FeatureInspector(props: Readonly<Props>): ReactNode {
  const { feature, cluster, layer, placeActions } = props;
  const { t } = useLingui();
  const fields = useInspectorFields(props);
  const showTable = cluster !== undefined && feature === undefined;
  const title = showTable
    ? t`Features in cluster (${cluster.pointCount})`
    : t`Feature`;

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
              hiddenColumnNames={fields.hiddenColumnNames}
            />
          ) : (
            <FeatureInspectorSingleView
              showBackToTable={cluster !== undefined && feature !== undefined}
              onBackToTable={props.onBackToTable}
              onBackToList={props.onBackToList}
              visibleProperties={fields.visibleProperties}
              properties={fields.properties}
              action={layer?.popup?.action}
              placeTarget={fields.placeTarget}
              placeActions={placeActions}
            />
          )}
        </div>
      </CanvasDrawer.Body>
    </CanvasDrawer>
  );
}
