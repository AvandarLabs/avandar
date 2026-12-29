import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { WaterDestinationKey } from "../WaterDestinations/WaterDestinationKey";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { WaterColors } from "../WaterBalance/useWaterColors";
import type { PlacedEquationPart } from "./getEquationLines";
import type { ReactNode } from "react";

type Props = {
  part: PlacedEquationPart;
  /** The baseline of its line. */
  y: number;
  fontSize: FitTextSize;
  colors: WaterColors;
  quietColor: string;
};

const { equation } = STORMWATER_PLACES;
/** The height of figures, as a share of their size. */
export const FIGURE_HEIGHT = 0.72;

/** One text of the equation, and the key before it if it is an amount. */
export function EquationPartLabel({
  part: { id, text, fieldPath, destination, x, keyX = x, slotWidth },
  y,
  fontSize,
  colors,
  quietColor,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {destination ? (
        <WaterDestinationKey
          location="equation"
          x={equation.x + keyX}
          y={y - (FIGURE_HEIGHT * fontSize) / 2}
          color={colors[destination]}
          {...{ destination, quietColor }}
        />
      ) : undefined}
      <LabelInRoom
        {...{ text, y, fontSize }}
        x={equation.x + x}
        width={slotWidth}
        bottom={y + 0.3 * fontSize}
        maxLines={1}
        fit={{ slotId: `balance.${id}`, fieldPath }}
      />
    </>
  );
}
