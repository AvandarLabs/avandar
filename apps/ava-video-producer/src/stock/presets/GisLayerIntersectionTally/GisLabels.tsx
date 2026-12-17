import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GisCaptionSlots } from "./GisCaptionSlots/GisCaptionSlots";
import { GisTally } from "./GisTally";
import type { GisCaptionSlot } from "./GisCaptionSlots/GisCaptionSlots";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  selectedQuantity: number;
  totalQuantity: number;
};
function _getCaptionSlots({
  input,
  tokens,
}: Readonly<{
  input: Readonly<Input>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
}>): GisCaptionSlot[] {
  const operationField =
    input.operation === "intersection" ? "intersection" : "difference";
  return [
    [
      input.copy.context,
      40,
      35,
      880,
      16,
      1,
      { slotId: "copy.context", fieldPath: ["copy", "context"] },
    ],
    [
      input.copy[operationField],
      40,
      79,
      880,
      16,
      1,
      { slotId: `copy.${operationField}`, fieldPath: ["copy", operationField] },
    ],
    ...input.layers.map((layer, index): GisCaptionSlot => {
      return [
        layer.label,
        40 + index * 270,
        119,
        250,
        14,
        3,
        {
          slotId: `layers.${index}.label`,
          fieldPath: ["layers", index, "label"],
        },
        index ? tokens.color.positive : tokens.color.accentAlt,
      ];
    }),
  ];
}

/**
 * Authored labels occupy fixed slots with complete text at every accepted
 * bound.
 */
export function GisLabels({
  input,
  frame,
  selectedQuantity,
  totalQuantity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slots = _getCaptionSlots({ input, tokens });
  return (
    <g>
      <GisCaptionSlots slots={slots} />
      <GisTally {...{ input, frame, selectedQuantity, totalQuantity }} />
    </g>
  );
}
