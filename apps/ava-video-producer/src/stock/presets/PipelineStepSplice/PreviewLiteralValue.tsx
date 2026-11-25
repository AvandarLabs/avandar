import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericPreviewValue } from "./GenericPreviewValue";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  isOutput: boolean;
  y: number;
  color: string;
};

function _getCheckedPreviewLayout(
  slot: SingleLineTextSlot,
  value: string,
  y: number,
): StockTextLayout {
  if (slot.text !== value || slot.x !== 88 || slot.y !== y) {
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

/** Paints checked Classic or Generic preview text for `PreviewValue`. */
export function PreviewLiteralValue(props: Readonly<Props>): ReactNode {
  const { value, isOutput, y, color } = props;
  const valueStyle = GraphicThemeHooks.useGraphicTokens().text.graphic.value;
  const slot = useStockRawTextSlot(
    isOutput ? "preview.outputValue" : "preview.inputValue",
  );
  const layout = _getCheckedPreviewLayout(slot, value, y);
  if (layout.profile === "classic") {
    return (
      <text
        data-preview-input={isOutput ? undefined : value}
        data-preview-output={isOutput ? value : undefined}
        aria-label={value}
        x={88}
        y={y}
        fontFamily={valueStyle.fontFamily}
        fontWeight={valueStyle.fontWeight}
        fontSize={valueStyle.fontSize}
        xmlSpace="preserve"
        fill={color}
      >
        {value}
      </text>
    );
  }
  return (
    <GenericPreviewValue
      slot={slot}
      value={value}
      isOutput={isOutput}
      x={88}
      y={y}
      color={color}
      style={layout.style}
      run={layout.layout.lines[0]?.run}
    />
  );
}
