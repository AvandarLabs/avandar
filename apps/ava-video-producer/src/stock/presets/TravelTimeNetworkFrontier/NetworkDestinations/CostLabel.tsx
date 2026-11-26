import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTravelCostsFromInput } from "../getTravelCostsFromInput";
import type { ReactNode } from "react";

type Props = {
  node: ReturnType<typeof getTravelCostsFromInput>[number];
  index: number;
};

/** The destination's shortest travel cost, right-aligned in the ledger. */
export function CostLabel({ node, index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(`nodes.${index}.cost`);
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  if (measured.value.profile === "generic") {
    return (
      <GenericText
        x={slot.x}
        y={slot.y}
        anchor="end"
        fill={tokens.color.text}
        role={slot.role}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
        slotId={slot.slotId}
      >
        {slot.text}
      </GenericText>
    );
  }
  return (
    <text
      data-cost-label={node.id}
      x={890}
      y={156 + index * 54}
      fill={tokens.color.text}
      textAnchor="end"
      fontSize={tokens.text.graphic.secondary.fontSize}
      fontFamily={tokens.text.graphic.secondary.fontFamily}
      fontWeight={tokens.text.graphic.secondary.fontWeight}
    >
      {node.cost}
    </text>
  );
}
