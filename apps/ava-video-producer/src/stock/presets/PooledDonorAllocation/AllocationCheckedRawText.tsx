import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { ClassicAllocationRawText } from "./ClassicAllocationRawText";
import { GenericAllocationRawText } from "./GenericAllocationRawText";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
  fill: string;
  poolBalance?: number;
  allocationTotalId?: string;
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
 * Paints one checked raw SVG numeric readout or ordinal for
 * `pooled-donor-allocation`, preserving Classic attributes byte-for-byte.
 */
export function AllocationCheckedRawText(props: Readonly<Props>): ReactNode {
  const { slotId, text, fill, poolBalance, allocationTotalId } = props;
  const slot = useStockRawTextSlot(slotId);
  const activeText = text ?? slot.text;
  const measured = getStockTextLayoutFromSlot(
    text === undefined ? slot : { ...slot, text: activeText },
  );
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  return measured.value.profile === "generic" ? (
    <GenericAllocationRawText
      slot={slot}
      activeText={activeText}
      fill={fill}
      poolBalance={poolBalance}
      allocationTotalId={allocationTotalId}
      style={measured.value.style}
      run={measured.value.layout.lines[0]?.run}
    />
  ) : (
    <ClassicAllocationRawText
      slot={slot}
      activeText={activeText}
      fill={fill}
      poolBalance={poolBalance}
      allocationTotalId={allocationTotalId}
    />
  );
}
