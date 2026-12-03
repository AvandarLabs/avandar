import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
};

/** The type scale step of the session's balancing totals. */
const TOTAL_SIZE = "28";

function _assertLiveTotalMatchesSlot(
  slot: Readonly<SingleLineTextSlot>,
  text: string,
): void {
  const allowedTexts = new Set([slot.text, ...(slot.envelopeTexts ?? [])]);
  if (!allowedTexts.has(text)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
}

function _measureCheckedTotal(
  slot: Readonly<SingleLineTextSlot>,
  activeText: string,
): StockTextLayout {
  _assertLiveTotalMatchesSlot(slot, activeText);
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

/** Paints one checked session balancing total in generic or Classic SVG. */
export function SessionTotalValue({
  slotId,
  text,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const totalSize = GraphicThemeHooks.useGraphicFontSize(TOTAL_SIZE);
  const slot = useStockRawTextSlot(slotId);
  const activeText = text ?? slot.text;
  const layout = _measureCheckedTotal(slot, activeText);
  if (layout.profile === "generic") {
    return (
      <GenericText
        x={slot.x}
        y={slot.y}
        anchor="start"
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
      {activeText}
    </text>
  );
}
