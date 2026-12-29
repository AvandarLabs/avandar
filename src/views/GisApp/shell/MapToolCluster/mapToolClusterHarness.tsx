import { useRef, useState } from "react";
import { useMapToolGestures } from "@/views/GisApp/MapCanvas/useMapToolGestures/useMapToolGestures";
import { MapToolCluster } from "@/views/GisApp/shell/MapToolCluster/MapToolCluster";
/** Shared map-tool harnesses for MapToolCluster tests. */
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { createFakeMap } from "@/views/GisApp/shell/MapToolCluster/createFakeMap";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { ReactNode } from "react";

type Props = {
  updateConfig: (update: (current: AvaMapConfig.T) => AvaMapConfig.T) => void;
  fakeMap: ReturnType<typeof createFakeMap>;
};

/** Renders area tool harness. */
export function AreaToolHarness({ updateConfig, fakeMap }: Props): ReactNode {
  const [mapToolMode, setMapToolMode] = useState<MapToolMode>({ type: "pan" });
  const mapRef = useRef(fakeMap.map);
  const { invalidRingStatus } = useMapToolGestures({
    mapRef,
    mapToolMode,
    onMapToolModeChange: setMapToolMode,
    updateConfig,
  });
  return (
    <>
      {invalidRingStatus ? <div role="status">{invalidRingStatus}</div> : null}
      <MapToolCluster
        mapToolMode={mapToolMode}
        onMapToolModeChange={setMapToolMode}
      />
    </>
  );
}
