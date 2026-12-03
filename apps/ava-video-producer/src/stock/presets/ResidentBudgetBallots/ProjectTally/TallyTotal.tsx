import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericTallyTotal } from "./GenericTallyTotal";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  total: number;
  x: number;
  y: number;
  isAbstention: boolean;
};

function _formatTotalIssues(
  issues: ReadonlyArray<{ item: string; slotId: string; reason: string }>,
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}

/** A tally's total, in the highlight for abstentions. */
export function TallyTotal({
  slotId,
  total,
  x,
  y,
  isAbstention,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const totalText = String(total);
  if (totalText !== slot.text) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatTotalIssues(measured.issues));
  }
  const fill = isAbstention ? tokens.color.highlight : tokens.color.text;
  if (measured.value.profile === "generic") {
    return (
      <GenericTallyTotal
        slot={slot}
        text={totalText}
        x={x}
        y={y}
        fill={fill}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      x={x}
      y={y}
      fill={fill}
      fontSize={tokens.text.graphic.body.fontSize}
      fontFamily={tokens.text.graphic.body.fontFamily}
      fontWeight={tokens.text.graphic.body.fontWeight}
    >
      {total}
    </text>
  );
}
