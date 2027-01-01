import { LiveMapViewerCanvas } from "@/views/GisApp/MapViewer/LiveMapViewerCanvas";
import { MapViewerState } from "@/views/GisApp/MapViewer/MapViewerState";
import { useMapDatasetAccess } from "@/views/GisApp/MapViewer/useLiveMapViewerState";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapViewerDisplay } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { ReactNode } from "react";

type Props = {
  avaMap: AvaMap.T;
  /** The salt that displaces the map's jittered points. */
  jitterSalt: string;
  display: MapViewerDisplay;
};

/** Gates the standalone live map's drawing on the viewer's dataset access. */
export function LiveMapViewerContent({
  avaMap,
  jitterSalt,
  display,
}: Readonly<Props>): ReactNode {
  const datasetAccess = useMapDatasetAccess(avaMap);
  if (datasetAccess !== "granted") {
    return (
      <MapViewerState
        kind={datasetAccess === "loading" ? "loading" : "noAccess"}
        heightPx={display.heightPx}
      />
    );
  }
  return (
    <LiveMapViewerCanvas
      avaMap={avaMap}
      jitterSalt={jitterSalt}
      display={display}
    />
  );
}
