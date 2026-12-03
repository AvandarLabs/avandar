import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ServiceSlot } from "./ServiceSlot";
import type { Input } from "../QueueRelief.schema";
import type { ReactNode } from "react";

type Props = {
  slot: Input["serviceSlots"][number];
  index: number;
  expansion: number;
  accent: string;
};

/** A named closed outline expands to full usable service capacity. */
export function QueueServiceBay({
  slot,
  index,
  expansion,
  accent,
}: Readonly<Props>): ReactNode {
  const label = useStockWrappedTextSlot(`serviceSlots.${index}.label`);
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <ServiceSlot
        slot={slot}
        index={index}
        expansion={expansion}
        accent={accent}
        tokens={tokens}
        scales={scales}
      />
      <FitText
        slotContext={label}
        text={slot.label}
        x={label.x}
        y={label.y}
        width={label.width}
        fontSize={14}
        maxLines={label.maxLines}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
