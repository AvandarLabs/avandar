import { IconPointer } from "@tabler/icons-react";
import { PanMapTool } from "@/views/GisApp/shell/MapToolCluster/PanMapTool";
import type { MapToolMode } from "@/views/GisApp/tools/MapToolMode.types";
import type { ReactNode } from "react";

type Props = {
  mapToolMode: MapToolMode;
  onMapToolModeChange: (mode: MapToolMode) => void;
  label: string;
};

/** The workspace toolbar's button for returning to pan-and-select mode. */
export function PanToolButton({
  mapToolMode,
  onMapToolModeChange,
  label,
}: Readonly<Props>): ReactNode {
  return (
    <PanMapTool
      label={label}
      icon={<IconPointer size={17} stroke={1.6} />}
      isPressed={mapToolMode.type === "pan"}
      onClick={() => {
        onMapToolModeChange({ type: "pan" });
      }}
    />
  );
}
