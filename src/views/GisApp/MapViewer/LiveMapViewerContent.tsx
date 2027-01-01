import { matchLiteral } from "@avandar/utils";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { mapSemanticColors } from "@/views/GisApp/basemap/mapColors";
import { MapViewerFrame } from "@/views/GisApp/MapViewer/MapViewerFrame";
import { MapViewerState } from "@/views/GisApp/MapViewer/MapViewerState";
import {
  useLiveMapViewerState,
  useMapDatasetAccess,
} from "@/views/GisApp/MapViewer/useLiveMapViewerState";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapViewerDisplay } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactNode } from "react";

type Props = {
  avaMap: AvaMap.T;
  /** The salt that displaces the map's jittered points. */
  jitterSalt: string;
  display: MapViewerDisplay;
};

const OFFLINE_BASEMAP: AvaMapConfig.Basemap = {
  type: "none",
  background: mapSemanticColors.background,
};

function LiveMapViewerCanvas({
  avaMap,
  jitterSalt,
  display,
}: Props): ReactNode {
  const isOnline = useIsOnline();
  const state = useLiveMapViewerState({
    avaMap,
    jitterSalt,
    camera: display.camera,
  });
  // A tile-free style lets MapLibre draw local layers while the map's
  // furniture continues to use the authored basemap attribution.
  const canvasBasemap =
    display.useOfflineBasemap &&
    !isOnline &&
    state.config.basemap.type !== "none"
      ? OFFLINE_BASEMAP
      : undefined;
  return (
    <MapViewerFrame
      mapName={avaMap.name}
      config={state.config}
      canvasBasemap={canvasBasemap}
      rendering={state.rendering}
      view={state.view}
      onViewChange={state.onViewChange}
      display={display}
      placesDatasetIds={state.placesDatasetIds}
    />
  );
}

/**
 * A live map the viewer can read, or no-access when a dataset is hidden.
 * Nothing is drawn or queried until dataset access is known.
 */
export function LiveMapViewerContent({
  avaMap,
  jitterSalt,
  display,
}: Props): ReactNode {
  const datasetAccess = useMapDatasetAccess(avaMap);
  return matchLiteral(datasetAccess, {
    loading: () => {
      return <MapViewerState kind="loading" heightPx={display.heightPx} />;
    },
    denied: () => {
      return <MapViewerState kind="noAccess" heightPx={display.heightPx} />;
    },
    granted: () => {
      return (
        <LiveMapViewerCanvas
          avaMap={avaMap}
          jitterSalt={jitterSalt}
          display={display}
        />
      );
    },
  });
}
