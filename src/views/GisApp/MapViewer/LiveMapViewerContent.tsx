import { MapViewerFrame } from "@/views/GisApp/MapViewer/MapViewerFrame";
import {
  useLiveMapViewerState,
  useMapDatasetAccess,
} from "@/views/GisApp/MapViewer/useLiveMapViewerState";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type {
  LiveMapViewerResult,
  MapViewerDisplay,
} from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactNode } from "react";

type MapProps = {
  avaMap: AvaMap.T;
  /** The salt that displaces the map's jittered points. */
  jitterSalt: string;
};

function LiveMapViewerCanvas({
  avaMap,
  jitterSalt,
  display,
}: Readonly<MapProps & { display: MapViewerDisplay }>): ReactNode {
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

/**
 * Supplies LiveMapViewer with the drawing only while every layer dataset
 * of this map is readable.
 */
export function LiveMapViewerContent({
  avaMap,
  jitterSalt,
  render,
}: Readonly<
  MapProps & { render: (result: LiveMapViewerResult) => ReactNode }
>): ReactNode {
  const datasetAccess = useMapDatasetAccess(avaMap);
  if (datasetAccess !== "granted") {
    return render({
      kind: datasetAccess === "loading" ? "loading" : "noAccess",
    });
  }
  return render({
    kind: "ready",
    draw: (display) => {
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
