import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDrillRecordLayoutFromInputAndFrame } from "./getDrillRecordLayoutFromInputAndFrame";
import { translateWrappedDrillSlot } from "./NestedDrilldownTextGeometry";
import type { Input } from "./NestedDrilldownWindow.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  record: Input["records"][number];
  index: number;
  accent: string;
};

/** Each supplied record moves once, then either occupies detail or recedes. */
export function DrillRecord(props: Readonly<Props>): ReactNode {
  const { frame, input, record, index, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slot = useStockWrappedTextSlot(`records.${index}.label`);
  const { x, y, width, height, isDetail, opacity, isSettled } =
    getDrillRecordLayoutFromInputAndFrame({ frame, input, record, motion });
  if (opacity === 0) {
    return undefined;
  }
  const translated = translateWrappedDrillSlot(slot, x + 4, y + 17, width - 8);
  return (
    <g opacity={opacity}>
      <StockRect
        data-record-id={record.id}
        data-detail-id={isDetail && isSettled ? record.id : undefined}
        x={x}
        y={y}
        width={width}
        height={height}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.elevated}
        stroke={isDetail ? accent : tokens.color.line}
      />
      <FitText
        slotContext={translated}
        text={record.label}
        x={x + 4}
        y={y + 17}
        width={translated.width}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
