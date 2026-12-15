import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { StockRect } from "../../primitives/StockRect";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RECORD_SLIP_START_HEIGHT } from "./DrillCompartmentGeometry.constants";
import { getDrillRecordLayoutFromInputAndFrame } from "./getDrillRecordLayoutFromInputAndFrame";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./NestedDrilldownWindow.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  record: Input["records"][number];
  index: number;
  accent: string;
};

type RecordLayout = ReturnType<typeof getDrillRecordLayoutFromInputAndFrame>;

const RECORD_LABEL_X_INSET = 4;
/** The label's padding inside its slip, both sides together. */
const RECORD_LABEL_HORIZONTAL_PADDING = 2 * RECORD_LABEL_X_INSET;
/** The label's first baseline below its slip's top edge. */
const RECORD_LABEL_BASELINE = 17;
/** Half the slip's default one-unit stroke, which insets its label. */
const RECORD_HALF_STROKE = 0.5;
/** The band of a stacked slip left visible above the next slip. */
const STACKED_RECORD_BAND = 28;
const RECORD_LABEL_TEXT_PROPS = {
  width: 268,
  fontSize: 14,
  maxLines: 2,
  breakLongWords: true,
  normalizeWhitespace: true,
} as const;

type RecordLabelProps = typeof RECORD_LABEL_TEXT_PROPS & {
  text: string;
  x: number;
  y: number;
};

/** A record's label props and the height its slip is drawn at. */
type RecordLabel = {
  labelProps: ComponentProps<typeof FitText>;
  height: number;
};

type CuratedRecordLabelOptions = {
  props: Readonly<Props>;
  layout: Readonly<RecordLayout>;
  labelProps: Readonly<RecordLabelProps>;
  slot: Readonly<WrappedTextSlot>;
  hint: Readonly<{ slotId: string; fieldPath: Array<string | number> }>;
  radius: number;
};

/**
 * Whether a later record of the same subgroup stacks onto this slip in the
 * middle phase.
 */
function _hasFollowingSubgroupSlip({
  input,
  record,
  index,
}: Readonly<Props>): boolean {
  return (
    input.selectionPath.length === 2 &&
    record.groups[0] === input.selectionPath[0] &&
    input.records.slice(index + 1).some((sibling) => {
      return (
        sibling.groups[0] === record.groups[0] &&
        sibling.groups[1] === record.groups[1]
      );
    })
  );
}

/**
 * The slip's drawn height. A receding slip shrinks no further than its
 * label's bottom edge plus the half stroke, and a tall label never grows
 * it past its starting height.
 */
function _getSlipHeight(
  layout: Readonly<RecordLayout>,
  labelBottom: number,
): number {
  if (layout.isDetail) {
    return layout.height;
  }
  const labelFloor = Math.min(
    RECORD_SLIP_START_HEIGHT,
    labelBottom + RECORD_HALF_STROKE,
  );
  return Math.max(layout.height, labelFloor);
}

/**
 * Classic admits at the setup width and rewraps as the slip widens. Each
 * line box starts one font size above its baseline and is one line tall,
 * so the label ends one font size above its first baseline plus its height.
 */
function _getClassicRecordLabel(
  layout: Readonly<RecordLayout>,
  labelProps: Readonly<RecordLabelProps>,
  measured: Readonly<StockTextLayout>,
): RecordLabel {
  const fontSize =
    measured.profile === "classic"
      ? measured.style.fontSize
      : measured.slot.fontSize;
  const labelBottom = RECORD_LABEL_BASELINE - fontSize + measured.height;
  return {
    labelProps: {
      ...labelProps,
      width: layout.width - RECORD_LABEL_HORIZONTAL_PADDING,
      fit: { skip: true },
    },
    height: _getSlipHeight(layout, labelBottom),
  };
}

/**
 * A curated label's wrap and its inner box travel with the slip at the
 * setup width. Its box is the slip as drawn, or the band a following slip
 * of the same stack leaves visible.
 */
function _getCuratedRecordLabel({
  props,
  layout,
  labelProps,
  slot,
  hint,
  radius,
}: Readonly<CuratedRecordLabelOptions>): RecordLabel {
  const inkBottom = Math.max(
    0,
    ...getStockSlotLineBounds(slot).map((line) => {
      return line.yMax - layout.y;
    }),
  );
  const height = _getSlipHeight(layout, inkBottom);
  const container = {
    left: layout.x,
    top: layout.y,
    width: labelProps.width + RECORD_LABEL_HORIZONTAL_PADDING,
    height: _hasFollowingSubgroupSlip(props)
      ? Math.min(STACKED_RECORD_BAND, height)
      : height,
    radius,
    stroke: RECORD_HALF_STROKE,
  };
  return { labelProps: { ...labelProps, fit: { ...hint, container } }, height };
}

function useDrillRecordLabel(
  props: Readonly<Props>,
  layout: Readonly<RecordLayout>,
  radius: number,
): RecordLabel | undefined {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  if (layout.opacity === 0) {
    return undefined;
  }
  const fieldPath = ["records", props.index, "label"];
  const hint = { slotId: fieldPath.join("."), fieldPath };
  const labelProps = {
    ...RECORD_LABEL_TEXT_PROPS,
    text: props.record.label,
    x: layout.x + RECORD_LABEL_X_INSET,
    y: layout.y + RECORD_LABEL_BASELINE,
  };
  const slot = getWrappedSlotFromHint({
    ...labelProps,
    item: "nested-drilldown-window",
    role,
    tokenPath: "text.graphic.data",
    hint,
  });
  if (VIDEO_FONT_REGISTRY[role.fontId].source === "curated") {
    return _getCuratedRecordLabel({
      props,
      layout,
      labelProps,
      slot,
      hint,
      radius,
    });
  }
  const measured = measureSlotForPaint({ collector, slot });
  return measured
    ? _getClassicRecordLabel(layout, labelProps, measured)
    : undefined;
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
  const { x, y, width, isDetail, opacity, isSettled } = layout;
  const radius = scales.corner(tokens.corner.chip);
  const label = useDrillRecordLabel(props, layout, radius);
  if (!label) {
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
        height={label.height}
        rx={radius}
        fill={tokens.color.elevated}
        stroke={isDetail ? accent : tokens.color.line}
      />
      <FitText {...label.labelProps} />
    </g>
  );
}
