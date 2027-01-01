import { MapViewerFrame } from "@/views/GisApp/MapViewer/MapViewerFrame";
import { useLiveMapViewerState } from "@/views/GisApp/MapViewer/useLiveMapViewerState";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapViewerDisplay } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactNode } from "react";

type Props = {
  avaMap: AvaMap.T;
  jitterSalt: string;
  display: MapViewerDisplay;
};

/** Draws the map authorized by LiveMapViewerContent or ReaderMapViewerAccess. */
export function LiveMapViewerCanvas({
  avaMap,
  jitterSalt,
  display,
}: Readonly<Props>): ReactNode {
  const state = useLiveMapViewerState({
    avaMap,
    jitterSalt,
    camera: display.camera,
  });
  return (
    <MapViewerFrame
      mapName={avaMap.name}
      config={state.config}
      rendering={state.rendering}
      initialView={state.initialView}
      onViewChange={state.onViewChange}
      display={display}
      placesDatasetIds={state.placesDatasetIds}
    />
  );
}
