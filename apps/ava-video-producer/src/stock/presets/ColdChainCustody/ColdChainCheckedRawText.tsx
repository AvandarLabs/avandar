import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  children: ReactNode;
  fill?: string;
  opacity?: number;
};

/**
 * Paints one checked `cold-chain-custody` raw `<text>` slot, preserving native
 * Classic markup and painting exact generic runs.
 */
export function ColdChainCheckedRawText({
  slotId,
  children,
  fill,
  opacity,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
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
  if (measured.value.profile === "classic") {
    return children;
  }
  const textNode = (
    <GenericText
      fill={fill}
      x={slot.x}
      y={slot.y}
      anchor={slot.anchor ?? "start"}
      role={slot.role}
      style={measured.value.style}
      run={measured.value.layout.lines[0]?.run}
      slotId={slot.slotId}
    >
      {slot.text}
    </GenericText>
  );
  return opacity === undefined ? textNode : <g opacity={opacity}>{textNode}</g>;
}
