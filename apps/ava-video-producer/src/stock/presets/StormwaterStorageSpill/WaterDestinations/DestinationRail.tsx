import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getPaintedLabelLayout } from "../../../primitives/LabelInRoom/getPaintedLabelLayout";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { getAmountCue } from "../WaterBalance/getAmountCue";
import { DestinationCaption } from "./DestinationCaption";
import type { StormwaterType } from "../StormwaterLabel/useStormwaterType";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { WaterBalance } from "../WaterBalance/getWaterBalance";
import type { WaterColors } from "../WaterBalance/useWaterColors";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  balance: WaterBalance;
  type: StormwaterType;
  colors: WaterColors;
  quietColor: string;
};

const { rail } = STORMWATER_PLACES;
/** The most lines of a name, where they end, and the room under them. */
const NAME = { maxLines: 4, bottom: 491, roomBelow: 10 };

/**
 * The four destinations under the scene, in the order of the balance. Each
 * name stands from the start, and its amount joins it once it is known.
 */
export function DestinationRail({
  frame,
  input: { copy },
  balance: { amounts, order },
  type,
  colors,
  quietColor,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const nameRoom = {
    width: rail.width,
    y: rail.nameY,
    bottom: NAME.bottom,
    fontSize: type.name,
    maxLines: NAME.maxLines,
  };
  // All amounts stand on one line, under the name with the most lines.
  const rise = Math.max(
    ...order.map((destination) => {
      const text = copy[destination];
      const layout = getPaintedLabelLayout({ ...nameRoom, role, text, x: 0 });
      return layout ? getLastBaselineRise(layout) : 0;
    }),
  );
  const amountY = rail.nameY + rise + NAME.roomBelow + type.amount * 0.8;
  return order.map((destination, index) => {
    const amount = amounts[destination];
    return (
      <DestinationCaption
        key={destination}
        {...{ destination, amount, amountY, nameRoom, quietColor }}
        x={rail.x + index * rail.pitch}
        name={copy[destination]}
        unit={copy.unit}
        amountSize={type.amount}
        color={colors[destination]}
        isKnown={frame >= getAmountCue(destination)}
      />
    );
  });
}
