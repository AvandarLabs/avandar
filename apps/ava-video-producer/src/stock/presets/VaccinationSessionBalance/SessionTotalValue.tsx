import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/** The type scale step of the session's balancing totals. */
const TOTAL_SIZE = "28";

/** Paints one checked session balancing total in generic or Classic SVG. */
export function SessionTotalValue({ slotId }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const totalSize = GraphicThemeHooks.useGraphicFontSize(TOTAL_SIZE);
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
  if (measured.value.profile === "generic") {
    return (
      <GenericText
        x={slot.x}
        y={slot.y}
        anchor="start"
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
  const data = tokens.text.graphic.data;
  return (
    <text
      x={slot.x}
      y={slot.y}
      fill={tokens.color.text}
      fontSize={totalSize}
      fontWeight={data.fontWeight}
      fontFamily={data.fontFamily}
    >
      {slot.text}
    </text>
  );
}
