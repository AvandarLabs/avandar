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
export function QueueServiceBay(props: Readonly<Props>): ReactNode {
  const { slot, index, expansion, accent } = props;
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
        container={container}
        expansion={expansion}
        accent={accent}
        tokens={tokens}
      />
      <FitText
        fit={{
          slotId: `serviceSlots.${index}.label`,
          fieldPath: ["serviceSlots", index, "label"],
          container,
        }}
        text={slot.label}
        x={container.left + 12}
        y={container.top + 20}
        width={container.width - 24}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
