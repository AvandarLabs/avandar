import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CargoShape } from "./cargoLook/CargoShape";
import { useSeenColor } from "./cargoLook/useSeenColor";
import {
  CARRIER_REACH,
  GROUND_Y,
  type CarrierMode,
} from "./cargoStage.constants";
import type { CargoScene } from "./getCargoSceneFromFrame";
import type { ReactNode } from "react";

const ROAD = `M18 ${GROUND_Y} H942`;

type Props = Pick<CargoScene, "mark"> & {
  /** What the last carrier is, for the length of its mark. */
  mode: CarrierMode;
  accent: string;
};

/**
 * The road, the person who receives the load, and a bracket where the last
 * carrier is to stop. The bracket takes the accent on the frame the carrier
 * stands there.
 */
export function CargoRoad({
  mode,
  mark: { x, isReached },
  accent,
}: Readonly<Props>): ReactNode {
  const { line, inactive } = GraphicThemeHooks.useGraphicTokens().color;
  const ahead = useSeenColor(inactive);
  const { left, right } = CARRIER_REACH[mode];
  const bracket = `M${x - left} 386 V391 H${x + right} V386`;
  return (
    <>
      <PersonGlyph x={910} y={347.25} size={60} role="worker" color={accent} />
      <CargoShape part="road" shape={{ kind: "path", d: ROAD }} color={line} />
      <g data-stop-mark={isReached ? "reached" : "ahead"}>
        <CargoShape
          part="stopMark"
          shape={{ kind: "path", d: bracket }}
          color={isReached ? accent : ahead}
        />
      </g>
    </>
  );
}
