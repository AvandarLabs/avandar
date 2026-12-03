import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../graphics-common/GenericText";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  children: ReactNode;
  fill?: string;
};

/** Keeps native classic markup and paints the exact declared generic style. */
export function GeospatialRawText({
  slot,
  children,
  fill,
}: Readonly<Props>): ReactNode {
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
  return (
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
}
