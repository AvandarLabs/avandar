import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getScalarTextFromChildren } from "../../graphics-common/getScalarTextFromChildren";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericReconnectLabelText } from "./GenericReconnectLabelText";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  x: number;
  y: number;
  children: ReactNode;
  dataGroupTotal?: number;
  dataAttemptTotal?: number;
};

function _getCheckedLabelLayout(
  slot: ReturnType<typeof useStockRawTextSlot>,
  x: number,
  y: number,
  text: string,
): StockTextLayout {
  if (slot.x !== x || slot.y !== y || slot.text !== text) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    const message = measured.issues
      .map((issue) => {
        return `${issue.item}/${issue.slotId}: ${issue.reason}`;
      })
      .join("\n");
    throw new Error(message);
  }
  return measured.value;
}

/**
 * Renders checked reconnect ledger count text while preserving exact Classic
 * native SVG attributes on legacy themes.
 */
export function CheckedReconnectLabelText({
  slotId,
  x,
  y,
  children,
  dataGroupTotal,
  dataAttemptTotal,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(slotId);
  const layout = _getCheckedLabelLayout(
    slot,
    x,
    y,
    getScalarTextFromChildren(children),
  );
  if (layout.profile === "generic") {
    return (
      <GenericReconnectLabelText
        slot={slot}
        fill={tokens.color.text}
        dataGroupTotal={dataGroupTotal}
        dataAttemptTotal={dataAttemptTotal}
        style={layout.style}
        run={layout.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      data-group-total={dataGroupTotal}
      data-attempt-total={dataAttemptTotal}
      x={x}
      y={y}
      fill={tokens.color.text}
      fontSize={tokens.text.graphic.label.fontSize}
      fontFamily={tokens.text.graphic.label.fontFamily}
      fontWeight={tokens.text.graphic.label.fontWeight}
    >
      {children}
    </text>
  );
}
