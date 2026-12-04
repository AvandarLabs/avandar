import { useRef, useState } from "react";
import { useMapToolGestures } from "@/views/GisApp/MapCanvas/useMapToolGestures/useMapToolGestures";
import { MapToolCluster } from "@/views/GisApp/shell/MapToolCluster/MapToolCluster";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { createFakeMap } from "@/views/GisApp/shell/MapToolCluster/createFakeMap";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { ReactNode } from "react";

type Props = {
  updateConfig: (update: (current: AvaMapConfig.T) => AvaMapConfig.T) => void;
  fakeMap: ReturnType<typeof createFakeMap>;
};

/** Test harness pairing MapToolCluster with measure gesture state. */
export function MeasureToolHarness({
  updateConfig,
  fakeMap,
}: Readonly<Props>): ReactNode {
  const [mapToolMode, setMapToolMode] = useState<MapToolMode>({ type: "pan" });
  const mapRef = useRef(fakeMap.map);
  const { measureVertices } = useMapToolGestures({
    mapRef,
    mapToolMode,
    onMapToolModeChange: setMapToolMode,
    updateConfig,
  });
  return (
    <MapToolCluster
      mapToolMode={mapToolMode}
      onMapToolModeChange={setMapToolMode}
      measureVertices={measureVertices}
    />
  );
}
