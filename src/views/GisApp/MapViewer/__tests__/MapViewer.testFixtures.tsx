import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { render } from "@/test-utils";
import { MapViewer } from "@/views/GisApp/MapViewer/MapViewer";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type {
  MapViewerDisplay,
  MapViewerSource,
} from "@/views/GisApp/MapViewer/MapViewer.types";

/** Fixed workspace ID shared across MapViewer unit tests. */
export const MAP_VIEWER_WORKSPACE_ID =
  "00000000-0000-4000-8000-0000000000aa" as Workspace.Id;

/** Fixed map ID shared across MapViewer unit tests. */
export const MAP_VIEWER_MAP_ID =
  "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id;

/** Deterministic jitter salt stubbed into MapViewer unit tests. */
export const MAP_VIEWER_JITTER_SALT = "map-secret-salt";

/** Default display configuration for interactive MapViewer tests. */
export const MAP_VIEWER_DISPLAY: MapViewerDisplay = {
  camera: { type: "saved" },
  heightPx: 400,
  showLegend: true,
  isInteractive: true,
};

/** Live-mode MapViewer source fixture backed by the test workspace. */
export const MAP_VIEWER_LIVE_SOURCE: MapViewerSource = {
  type: "live",
  mapId: MAP_VIEWER_MAP_ID,
  workspaceId: MAP_VIEWER_WORKSPACE_ID,
};

/** Snapshot-mode MapViewer source fixture for published dashboard tests. */
export const MAP_VIEWER_SNAPSHOT_SOURCE: MapViewerSource = {
  type: "snapshot",
  mapId: MAP_VIEWER_MAP_ID,
  dashboardId: "00000000-0000-4000-8000-0000000000d1" as Dashboard.Id,
  snapshotRevision: "00000000-0000-4000-8000-0000000000e1",
};

/** Builds a test `AvaMap.T` containing the supplied layers. */
export function createTestViewerMap(layers: readonly MapLayer.T[]): AvaMap.T {
  return Model.make("AvaMap", {
    id: MAP_VIEWER_MAP_ID,
    workspaceId: MAP_VIEWER_WORKSPACE_ID,
    ownerId: "00000000-0000-4000-8000-0000000000b1" as User.Id,
    ownerProfileId: "00000000-0000-4000-8000-0000000000b2" as UserProfile.Id,
    createdAt: "2026-08-14T00:00:00.000Z",
    updatedAt: "2026-08-14T00:00:00.000Z",
    name: "Coverage risk",
    description: undefined,
    isPublic: false,
    isRestricted: false,
    slug: undefined,
    config: { ...AvaMapConfig.makeEmpty(), layers: [...layers] },
  });
}

/** Builds a minimal `useAvaMapRender` return stub for MapViewer tests. */
export function createTestViewerRendering(
  hasDrawnDisputedFeature = false,
): unknown {
  return {
    spec: { sources: {}, layers: [] },
    interactiveLayerIds: [],
    layerViewStates: new Map(),
    layerBounds: new Map(),
    legendUpdates: new Map(),
    categoryValueNames: new Map(),
    hasDrawnDisputedFeature,
    layerFeatureCollections: new Map(),
  };
}

/** Renders `MapViewer` inside a fresh non-retrying QueryClientProvider. */
export function renderMapViewer(
  source: MapViewerSource,
  display: MapViewerDisplay = MAP_VIEWER_DISPLAY,
): void {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MapViewer source={source} display={display} />
    </QueryClientProvider>,
  );
}

/** Builds a single-layer `MapSnapshot` containing one point feature. */
export function createTestMapSnapshot(
  layer: MapLayer.T,
  point: GeoJSON.Point,
): MapSnapshot {
  return {
    version: 1,
    mapId: MAP_VIEWER_MAP_ID,
    mapName: "Coverage risk",
    config: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
    layers: [
      {
        layerId: layer.id,
        featureCollection: {
          type: "FeatureCollection",
          features: [
            { type: "Feature", id: 0, geometry: point, properties: {} },
          ],
        },
        aggregation: undefined,
      },
    ],
  };
}
