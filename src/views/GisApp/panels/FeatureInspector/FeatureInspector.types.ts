import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ClusterSelection } from "@/views/GisApp/MapCanvas/MapInstanceHelpers/MapInstanceHelpers";
import type { PointResults } from "@/views/GisApp/useFeatureInspector";
import type { PlaceFeatureActionHandlers } from "@/views/GisApp/places/PlaceTool.types";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { RefObject } from "react";

/** What the drawer shows and the actions it offers. */
export type Props = {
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
