import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { buildCellLiteralPresentation } from "./CellNormalizationTextGeometry";
import { GenericCellLiteralValue } from "./GenericCellLiteralValue";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  value: string;
  x: number;
  y: number;
  showWhitespace: boolean;
  color?: string;
  opacity?: number;
  letterSpacing?: number;
};

function _getCheckedLayout(
  slot: SingleLineTextSlot,
  displayText: string,
  x: number,
  y: number,
): StockTextLayout {
  if (slot.text !== displayText || slot.x !== x || slot.y !== y) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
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
  return measured.value;
}

/**
 * Whitespace substitution is presentation-only. Aria retains the exact data.
 */
export function CellLiteralValue(props: Readonly<Props>): ReactNode {
  const { slotId, value, x, y, showWhitespace, color } = props;
  const opacity = props.opacity ?? 1;
  const letterSpacing = props.letterSpacing ?? 0;
  const valueStyle = GraphicThemeHooks.useGraphicTokens().text.graphic.value;
  const slot = useStockRawTextSlot(slotId);
  const displayText = buildCellLiteralPresentation(value, showWhitespace);
  const layout = _getCheckedLayout(slot, displayText, x, y);
  if (layout.profile === "classic") {
    return (
      <text
        aria-label={value}
        x={x}
        y={y}
        fontSize={valueStyle.fontSize}
        fontFamily={valueStyle.fontFamily}
        fontWeight={valueStyle.fontWeight}
        xmlSpace="preserve"
        fill={color ?? valueStyle.color}
        opacity={opacity}
        letterSpacing={letterSpacing}
      >
        {displayText}
      </text>
    );
  }
  return (
    <GenericCellLiteralValue
      slot={slot}
      value={value}
      x={x}
      y={y}
      style={layout.style}
      preflightRun={layout.layout.lines[0]?.run}
      color={color}
      opacity={opacity}
      letterSpacing={letterSpacing}
    />
  );
}
