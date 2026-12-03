import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  activeText: string;
  fill: string;
  poolBalance?: number;
  allocationTotalId?: string;
};

/** Paints byte-identical Classic raw SVG text for `pooled-donor-allocation`. */
export function ClassicAllocationRawText(props: Readonly<Props>): ReactNode {
  const { slot, activeText, fill, poolBalance, allocationTotalId } = props;
  if (slot.anchor === "middle") {
    return (
      <text
        x={slot.x}
        y={slot.y}
        textAnchor="middle"
        fontSize={slot.fontSize}
        fontWeight={slot.role.fontWeight}
        fontFamily={slot.role.fontFamily}
        fill={fill}
      >
        {activeText}
      </text>
    );
  }
  return (
    <text
      data-pool-balance={poolBalance}
      data-allocation-total={allocationTotalId}
      x={slot.x}
      y={slot.y}
      textAnchor={slot.anchor === "end" ? "end" : undefined}
      fill={fill}
      fontSize={slot.fontSize}
      fontFamily={slot.role.fontFamily}
      fontWeight={slot.role.fontWeight}
    >
      {activeText}
    </text>
  );
}
