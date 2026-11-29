import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getTravelCostsFromInput } from "../getTravelCostsFromInput";
import type { ReactNode } from "react";

type Props = {
  node: ReturnType<typeof getTravelCostsFromInput>[number];
  index: number;
};

function _assertLiveCostMatchesSlot(
  slot: Readonly<SingleLineTextSlot>,
  text: string,
): void {
  const allowedTexts = new Set([slot.text, ...(slot.envelopeTexts ?? [])]);
  if (!allowedTexts.has(text)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
}

function _measureCheckedCost(
  slot: Readonly<SingleLineTextSlot>,
  activeText: string,
): StockTextLayout {
  _assertLiveCostMatchesSlot(slot, activeText);
  const measured = getStockTextLayoutFromSlot({ ...slot, text: activeText });
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  return measured.value;
}

/** The destination's shortest travel cost, right-aligned in the ledger. */
export function CostLabel({ node, index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(`nodes.${index}.cost`);
  const activeText = String(node.cost);
  const layout = _measureCheckedCost(slot, activeText);
  if (layout.profile === "generic") {
    return (
      <GenericText
        x={slot.x}
        y={slot.y}
        anchor="end"
        fill={tokens.color.text}
        role={slot.role}
        style={layout.style}
        run={layout.layout.lines[0]?.run}
        slotId={slot.slotId}
      >
        {activeText}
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
