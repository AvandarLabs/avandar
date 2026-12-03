import { FitText } from "../../primitives/FitText/FitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useArgumentTextSlot } from "./ArgumentTextSlotsContext";
import type { Input } from "./ArgumentBridge.schema";
import type { ReactNode } from "react";
/** Inputs for PremiseStrip. */
type Props = {
  index: number;
  premise: Input["premises"][number];
  x: number;
  center: number;
  slotWidth: number;
};
/** A fixed-size strip keeps the complete premise readable below the deck. */
export function PremiseStrip({
  premise,
  index,
  x,
  slotWidth,
}: Readonly<Props>): ReactNode {
  const slot = useArgumentTextSlot(`premises.${index}.text`);
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <StockRect
        x={x + 4}
        y={410}
        width={slotWidth - 8}
        height={142}
        rx={scales.corner(tokens.corner.cell)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <FitText
        slotContext={slot}
        text={premise.text}
        x={slot.x}
        y={slot.y}
        width={slot.width}
        fontSize={getFitTextSizeFromSlot(slot)}
        maxLines={slot.maxLines}
        anchor="middle"
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
