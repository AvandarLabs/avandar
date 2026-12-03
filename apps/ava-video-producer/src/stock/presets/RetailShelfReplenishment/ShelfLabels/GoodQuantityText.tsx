import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericGoodQuantityText } from "./GenericGoodQuantityText";
import type { ReactNode } from "react";

type Props = {
  index: number;
  goodId: string;
  quantity: number;
};

function _formatQuantityIssues(
  issues: ReadonlyArray<{ item: string; slotId: string; reason: string }>,
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}

/** Paints a checked shelf quantity counter while preserving Classic markup. */
export function GoodQuantityText({
  index,
  goodId,
  quantity,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`goods.${index}.quantity`);
  const quantityText = String(quantity);
  const allowedTexts = new Set([slot.text, ...(slot.envelopeTexts ?? [])]);
  if (!allowedTexts.has(quantityText)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const secondary = GraphicThemeHooks.useGraphicTokens().text.graphic.secondary;
  const measured = getStockTextLayoutFromSlot({ ...slot, text: quantityText });
  if (!measured.ok) {
    throw new Error(_formatQuantityIssues(measured.issues));
  }
  if (measured.value.profile === "generic") {
    return (
      <GenericGoodQuantityText
        slot={slot}
        goodId={goodId}
        quantityText={quantityText}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      data-quantity={goodId}
      x={slot.x}
      y={slot.y}
      fontSize={secondary.fontSize}
      fontFamily={secondary.fontFamily}
      fontWeight={secondary.fontWeight}
      fill="currentColor"
    >
      {quantity}
    </text>
  );
}
