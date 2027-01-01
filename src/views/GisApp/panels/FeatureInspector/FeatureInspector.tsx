import { useLingui } from "@lingui/react/macro";
import { CanvasDrawer } from "@/components/CanvasDrawer/CanvasDrawer";
import { FeatureInspectorHeader } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorHeader/FeatureInspectorHeader";
import type { ReactNode } from "react";
import { InspectorContent } from "@/views/GisApp/panels/FeatureInspector/InspectorContent";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type { PointResults } from "@/views/GisApp/useFeatureInspector";
import type { PlaceFeatureActionHandlers } from "@/views/GisApp/places/PlaceTool.types";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { RefObject } from "react";

const FEATURE_DRAWER_REGION_ID = "gis-feature-drawer-region";
const FEATURE_DRAWER_TITLE_ID = "gis-feature-drawer-title";

type Props = {
  opened: boolean;
  onClose: () => void;
  feature: GeoJSON.Feature | undefined;
  cluster: ClusterSelection | undefined;
  canvasRef: RefObject<HTMLElement | null>;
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

/** The drawer's heading for whatever it currently shows. */
function useInspectorTitle(props: Readonly<Props>): string {
  const { feature, cluster, pointResults } = props;
  const { t } = useLingui();
  if (feature === undefined && cluster !== undefined) {
    return t`Features in cluster (${cluster.pointCount})`;
  }
  if (feature === undefined && pointResults !== undefined) {
    const total = pointResults.groups.reduce((sum, group) => {
      return sum + group.features.length;
    }, 0);
    return t`Points here (${total})`;
  }
  return t`Feature`;
}

/**
 * Shows the drawer under the map for what a click found: a cluster's member
 * features, the points sharing a spot, or one feature's fields. A feature
 * reached from either table can return to it, and one opened over a feature
 * list can return to the list.
 */
export function FeatureInspector(props: Readonly<Props>): ReactNode {
  const title = useInspectorTitle(props);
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
          <InspectorContent {...props} />
        </div>
      </CanvasDrawer.Body>
    </CanvasDrawer>
  );
}
