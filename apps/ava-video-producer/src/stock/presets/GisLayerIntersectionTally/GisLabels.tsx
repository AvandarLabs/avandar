import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GisCaptionSlots } from "./GisCaptionSlots/GisCaptionSlots";
import { GisTally } from "./GisTally";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  selectedQuantity: number;
  totalQuantity: number;
};

/** Authored labels occupy checked slots with complete text at every bound. */
export function GisLabels({
  input,
  frame,
  selectedQuantity,
  totalQuantity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const operationSlotId =
    input.operation === "intersection"
      ? "copy.intersection"
      : "copy.difference";
  const slots = [
    { slotId: "copy.context" },
    { slotId: operationSlotId },
    ...input.layers.map((_layer, index) => {
      return {
        slotId: `layers.${index}.label`,
        color: index ? tokens.color.positive : tokens.color.accentAlt,
      };
    }),
  ];
  return (
    <g>
      <GisCaptionSlots slots={slots} />
      <GisTally
        input={input}
        frame={frame}
        selectedQuantity={selectedQuantity}
        totalQuantity={totalQuantity}
      />
    </g>
  );
}
