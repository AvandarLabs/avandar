import { FitText } from "../../../primitives/FitText/FitText";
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
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const top = 154 + index * 100;
  // The caption stays fixed as the outline widens, so use the settled bay.
  const container = {
    left: 344,
    top,
    width: 272,
    height: 90,
    radius: scales.corner(6),
    stroke: 0.5,
  };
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
        fit={{
          slotId: `serviceSlots.${index}.label`,
          fieldPath: ["serviceSlots", index, "label"],
          container,
        }}
        text={slot.label}
        x={356}
        y={174 + index * 100}
        width={248}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
