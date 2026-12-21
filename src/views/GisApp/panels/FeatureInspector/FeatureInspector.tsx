import { useLingui } from "@lingui/react/macro";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { CanvasDrawer } from "@/components/CanvasDrawer/CanvasDrawer";
import { ClusterFeatureTable } from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTable";
import { FeatureInspectorHeader } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorHeader/FeatureInspectorHeader";
import { FeatureInspectorSingleView } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorSingleView";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import { PLACE_ID_COLUMN_NAME } from "@/views/GisApp/places/withPlaceIdColumn/withPlaceIdColumn";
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

function _filterPopupProperties(
  options: Readonly<{
    layer: MapLayer.T | undefined;
    properties: Record<string, unknown>;
  }>,
): Record<string, unknown> {
  const { layer, properties } = options;
  if (!layer) {
    return properties;
  }
  const popupColumnNames = MapLayer.toPopupColumnNames(layer);
  if (popupColumnNames === "all") {
    return properties;
  }
  const allowedKeys = new Set(popupColumnNames);
  return Object.fromEntries(
    Object.entries(properties).filter(([key]) => {
      return allowedKeys.has(key);
    }),
  );
}

/**
 * The clicked place and the fields it shows. A place's `place_id` only
 * identifies the row for Edit, Move, and Delete, so it is never shown.
 * When the layer restricts its popup fields, excluded paint columns are
 * filtered out of `visibleProperties` while `properties` stays intact.
 */
function _getPlaceView(
  options: Readonly<{
    layer: MapLayer.T | undefined;
    properties: Record<string, unknown>;
    placeActions: PlaceFeatureActionHandlers | undefined;
  }>,
): {
  placeTarget: PlaceFeatureTarget | undefined;
  visibleProperties: Record<string, unknown>;
} {
  const { properties } = options;
  const datasetId = getPlacesLayerDatasetId(
    options.layer,
    options.placeActions?.placesDatasetIds ?? NO_PLACES_DATASETS,
  );
  if (!datasetId) {
    return {
      placeTarget: undefined,
      visibleProperties: _filterPopupProperties({
        layer: options.layer,
        properties,
      }),
    };
  }
  const { [PLACE_ID_COLUMN_NAME]: placeId, ...withoutPlaceId } = properties;
  return {
    placeTarget:
      typeof placeId === "string" ? { datasetId, placeId } : undefined,
    visibleProperties: _filterPopupProperties({
      layer: options.layer,
      properties: withoutPlaceId,
    }),
  };
}

function _getHiddenClusterColumns({
  layer,
  placeActions,
}: Readonly<{
  layer: MapLayer.T | undefined;
  placeActions: PlaceFeatureActionHandlers | undefined;
}>): readonly string[] | undefined {
  return getPlacesLayerDatasetId(
    layer,
    placeActions?.placesDatasetIds ?? NO_PLACES_DATASETS,
  )
    ? [PLACE_ID_COLUMN_NAME]
    : undefined;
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
  const placeView = _getPlaceView({ layer, properties, placeActions });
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
