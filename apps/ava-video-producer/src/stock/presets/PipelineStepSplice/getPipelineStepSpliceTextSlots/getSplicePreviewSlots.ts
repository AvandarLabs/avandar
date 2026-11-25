import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  createSpliceNeighbor,
  getSpliceNativeValueRole,
  getSpliceSlotDiagnostic,
  SPLICE_ITEM,
  SPLICE_UNIT_HALF_STROKE,
  type SpliceThemeMetrics,
} from "../PipelineStepSpliceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PipelineStepSplice.schema";

const PANEL_LEFT = 64;
const PANEL_TOP = 416;
const PANEL_WIDTH = 832;
const PANEL_HEIGHT = 154;
const DIVIDER_Y = 488;

const PREVIEW_RELATIONS: readonly StockTextNeighbors[] = [
  { slotId: "preview.inputLabel", below: ["preview.inputValue"] },
  { slotId: "preview.inputValue", above: ["preview.inputLabel"] },
  { slotId: "preview.outputLabel", below: ["preview.outputValue"] },
  { slotId: "preview.outputValue", above: ["preview.outputLabel"] },
];

function _getPreviewSlotBounds(
  slot: TextSlot,
  isOutput: boolean,
  metrics: SpliceThemeMetrics,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: PANEL_WIDTH,
    height: PANEL_HEIGHT,
    radius: metrics.panelRadius,
    stroke: SPLICE_UNIT_HALF_STROKE,
    top: PANEL_TOP,
  });
  const left = PANEL_LEFT + SPLICE_UNIT_HALF_STROKE + inset;
  const right = PANEL_LEFT + PANEL_WIDTH - SPLICE_UNIT_HALF_STROKE - inset;
  const top = isOutput
    ? DIVIDER_Y + SPLICE_UNIT_HALF_STROKE
    : PANEL_TOP + SPLICE_UNIT_HALF_STROKE;
  const bottom = isOutput
    ? PANEL_TOP + PANEL_HEIGHT - SPLICE_UNIT_HALF_STROKE
    : DIVIDER_Y - SPLICE_UNIT_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _createPreviewValueSlot(
  theme: ResolvedVideoTheme,
  fieldKey: "inputValue" | "outputValue",
  text: string,
  y: number,
): SingleLineTextSlot {
  const role = getSpliceNativeValueRole(theme);
  return {
    item: SPLICE_ITEM,
    slotId: `preview.${fieldKey}`,
    fieldPath: ["preview", fieldKey],
    tokenPath: "text.graphic.value",
    text,
    role,
    fontSize: role.fontSize,
    x: 88,
    y,
    width: Math.max(0.01, PANEL_LEFT + PANEL_WIDTH - 88),
    policy: "single-line",
    classicValidation: { policy: "unbounded", allowParagraphs: true },
  };
}

function _buildPreviewRowEntries(
  theme: ResolvedVideoTheme,
  labelKey: "inputLabel" | "outputLabel",
  valueKey: "inputValue" | "outputValue",
  label: string,
  value: string,
  labelY: number,
  isOutput: boolean,
): Array<{ slot: TextSlot; isOutput: boolean }> {
  return [
    {
      slot: getStockLabelSlot(
        theme,
        SPLICE_ITEM,
        ["preview", labelKey],
        label,
        88,
        labelY,
        784,
        14,
        1,
      ),
      isOutput,
    },
    {
      slot: _createPreviewValueSlot(theme, valueKey, value, labelY + 27),
      isOutput,
    },
  ];
}

function _buildPreviewEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): Array<{ slot: TextSlot; isOutput: boolean }> {
  return [
    ..._buildPreviewRowEntries(
      theme,
      "inputLabel",
      "inputValue",
      input.preview.inputLabel,
      input.preview.inputValue,
      441,
      false,
    ),
    ..._buildPreviewRowEntries(
      theme,
      "outputLabel",
      "outputValue",
      input.preview.outputLabel,
      input.preview.outputValue,
      516,
      true,
    ),
  ];
}

/**
 * Declares conditional preview panel labels and literal values for
 * `getPipelineStepSpliceTextSlots`.
 */
export function getSplicePreviewSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: SpliceThemeMetrics,
): TextSlot[] {
  if (!input.showPreview) {
    return [];
  }
  const diagnostic = getSpliceSlotDiagnostic({
    theme,
    boxNeighbor: createSpliceNeighbor("preview.panel", "sketch.box"),
    shapeNeighbor: createSpliceNeighbor("preview.divider", "sketch.shape"),
    motionKind: "entrance",
    motionNeighbor: createSpliceNeighbor(
      "preview.unfold",
      "motion.entrance.easing",
    ),
  });
  const bounded = _buildPreviewEntries(input, theme).map(
    ({ slot, isOutput }) => {
      return {
        ...slot,
        availableBounds: _getPreviewSlotBounds(slot, isOutput, metrics),
        ...diagnostic,
      };
    },
  );
  return [...withStockTextClearance(bounded, PREVIEW_RELATIONS)];
}
