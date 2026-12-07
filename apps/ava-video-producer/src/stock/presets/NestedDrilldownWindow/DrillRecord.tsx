import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { getStockLabelSlot } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDrillRecordLayoutFromInputAndFrame } from "./getDrillRecordLayoutFromInputAndFrame";
import type { Input } from "./NestedDrilldownWindow.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  record: Input["records"][number];
  index: number;
  accent: string;
};

type RecordLayout = ReturnType<typeof getDrillRecordLayoutFromInputAndFrame>;

const RECORD_WRAP_WIDTH = 268;

function _getRecordLabelHeight(
  { input, record, index }: Readonly<Props>,
  isDetail: boolean,
): number {
  const isSelectedParent = record.groups[0] === input.selectionPath[0];
  const hasSubgroups = input.selectionPath.length === 2;
  const hasFollowingSubgroupSlip =
    hasSubgroups &&
    isSelectedParent &&
    input.records.slice(index + 1).some((sibling) => {
      return (
        sibling.groups[0] === record.groups[0] &&
        sibling.groups[1] === record.groups[1]
      );
    });
  if (!isDetail && (isSelectedParent || !hasSubgroups)) {
    return 20;
  }
  return hasFollowingSubgroupSlip ? 28 : 40;
}

function useDrillRecordFit(
  props: Readonly<Props>,
  { x, y, width, opacity, isDetail }: Readonly<RecordLayout>,
  radius: number,
) {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  if (opacity === 0) {
    return undefined;
  }
  const fieldPath = ["records", props.index, "label"];
  const slot = getStockLabelSlot(
    theme,
    "nested-drilldown-window",
    fieldPath,
    props.record.label,
    x + 4,
    y + 17,
    RECORD_WRAP_WIDTH,
    14,
    2,
  );
  if (VIDEO_FONT_REGISTRY[slot.role.fontId].source !== "curated") {
    // Classic admits at the setup width and rewraps as the slip widens.
    const measured = measureSlotForPaint({ collector, slot });
    return measured ? { width: width - 8, fit: { skip: true } } : undefined;
  }
  // The wrap and its inner box travel with the slip at the setup width.
  const container = {
    left: x,
    top: y,
    width: RECORD_WRAP_WIDTH + 8,
    height: _getRecordLabelHeight(props, isDetail),
    radius,
    stroke: 0.5,
  };
  return {
    width: RECORD_WRAP_WIDTH,
    fit: { slotId: slot.slotId, fieldPath, container },
  };
}

/** Each supplied record moves once, then either occupies detail or recedes. */
export function DrillRecord(props: Readonly<Props>): ReactNode {
  const { frame, input, record, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const layout = getDrillRecordLayoutFromInputAndFrame({
    frame,
    input,
    record,
    motion,
  });
  const { x, y, width, height, isDetail, opacity, isSettled } = layout;
  const radius = scales.corner(tokens.corner.chip);
  const textFit = useDrillRecordFit(props, layout, radius);
  if (!textFit) {
    return undefined;
  }
  return (
    <g opacity={opacity}>
      <StockRect
        data-record-id={record.id}
        data-detail-id={isDetail && isSettled ? record.id : undefined}
        x={x}
        y={y}
        width={width}
        height={height}
        rx={radius}
        fill={tokens.color.elevated}
        stroke={isDetail ? accent : tokens.color.line}
      />
      <FitText
        {...textFit}
        text={record.label}
        x={x + 4}
        y={y + 17}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
