import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSeenColor } from "../cargoLook/useSeenColor";
import { CargoCart } from "./CargoCart";
import { CargoHoist } from "./CargoHoist";
import type { Input } from "../AidCargoModeHandoff.schema";
import type { CargoEquipmentPose } from "../getCargoSceneFromFrame";
import type { ReactNode } from "react";

type Props = {
  equipment: CargoEquipmentPose | undefined;
  parcels: Input["parcels"];
};

/** What holds the load between two carriers. Nothing outside a transfer. */
export function CargoEquipment({
  equipment,
  parcels,
}: Readonly<Props>): ReactNode {
  const { inactive } = GraphicThemeHooks.useGraphicTokens().color;
  const color = useSeenColor(inactive);
  if (!equipment) {
    return null;
  }
  const { method, opacity } = equipment;
  return (
    <g data-mechanism={method} opacity={opacity}>
      {equipment.method === "hoist" ? (
        <CargoHoist
          ids={parcels.map(prop("id"))}
          lines={equipment.lines}
          rail={equipment.rail}
          color={color}
        />
      ) : (
        <CargoCart
          x={equipment.x}
          loadY={equipment.loadY}
          numParcels={parcels.length}
          color={color}
        />
      )}
    </g>
  );
}
