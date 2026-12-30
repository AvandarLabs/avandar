import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CargoCarrier } from "./CargoCarrier";
import { CargoEquipment } from "./CargoEquipment/CargoEquipment";
import { CargoLabels } from "./CargoLabels";
import { useSeenColor } from "./cargoLook/useSeenColor";
import { CargoParcel } from "./CargoParcel";
import { CargoRoad } from "./CargoRoad";
import { getCargoSceneFromFrame } from "./getCargoSceneFromFrame";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./AidCargoModeHandoff.schema";
import type { ReactNode } from "react";

/** Complete input with frame-controlled graphic properties. */
export type Props = GraphicProps & { input: Input };

/**
 * The same parcels move from carrier to carrier. At each stop a hoist or a
 * cart takes the whole load to the next deck, and only then that carrier
 * drives on. The last one stops at its mark in front of whoever receives it.
 */
export function AidCargoModeHandoff({
  input,
  frame,
  accent: ownAccent,
}: Readonly<Props>): ReactNode {
  const accent = useSeenColor(ownAccent);
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getCargoSceneFromFrame({ frame, motion, input });
  return (
    <g>
      <CargoLabels input={input} carriers={scene.carriers} accent={accent} />
      <CargoRoad
        mode={input.carriers[input.carriers.length - 1].mode}
        mark={scene.mark}
        accent={accent}
      />
      {input.carriers.map((carrier, index) => {
        return (
          <CargoCarrier
            key={carrier.id}
            carrier={carrier}
            x={scene.carriers[index]}
            accent={accent}
          />
        );
      })}
      <CargoEquipment equipment={scene.equipment} parcels={input.parcels} />
      {input.parcels.map((parcel, index) => {
        return (
          <CargoParcel
            key={parcel.id}
            parcel={parcel}
            index={index}
            pose={scene.parcels[index]}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
