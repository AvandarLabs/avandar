import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericQuantityTotal } from "./GenericQuantityTotal";
import type { ReactNode } from "react";

type Props = {
  quantity: "stated" | "received" | "correction" | "unresolved";
  index: number;
  total: number;
};

function _formatIssues(
  issues: ReadonlyArray<{ item: string; slotId: string; reason: string }>,
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}

/**
 * Prints an independently counted payment quantity below its key for
 * `PaymentQuantity`.
 */
export function QuantityTotal({
  quantity,
  index,
  total,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(`totals.${quantity}`);
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  if (measured.value.profile === "generic") {
    return (
      <GenericQuantityTotal
        slot={slot}
        index={index}
        fill={tokens.color.text}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      data-quantity-total={index}
      x={76 + index * 224}
      y={258}
      fill={tokens.color.text}
      fontFamily={tokens.text.graphic.body.fontFamily}
      fontWeight={tokens.text.graphic.body.fontWeight}
      fontSize={tokens.text.graphic.body.fontSize}
    >
      {total}
    </text>
  );
}
