import { prop } from "@avandar/utils";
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
        />
      ) : (
        <CargoCart
          x={equipment.x}
          loadY={equipment.loadY}
          numParcels={parcels.length}
        />
      )}
    </g>
  );
}
