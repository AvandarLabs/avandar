import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createPickerNeighbor,
  getPickerResultDisplay,
  getPickerSelectLabel,
  getPickerSlotDiagnostic,
  getPickerTileHalfStroke,
  GROUPED_VALUE_PICKER_ITEM,
  RESULT_CARD_CORNER,
  RESULT_CARD_HEIGHT,
  RESULT_CARD_WIDTH,
  RESULT_CARD_X,
  RESULT_CARD_Y,
  TILE_WIDTH,
  TILE_Y,
} from "../GroupedValuePickerTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../GroupedValuePicker.schema";

type HeaderResultOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type HeaderSlotConfig = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: 18 | 16 | 14;
  maxLines: number;
};

function _overlapsRangeX(
  lines: ReturnType<typeof getStockSlotLineBounds>,
  xMin: number,
  xMax: number,
): boolean {
  return lines.some((line) => {
    return line.xMax > xMin && line.xMin < xMax;
  });
}

function _getHeaderBottomAboveBoxes(
  input: Readonly<Input>,
  base: WrappedTextSlot,
  theme: ResolvedVideoTheme,
): {
  bottom: number;
  boxNeighbor: ReturnType<typeof createPickerNeighbor> | undefined;
} {
  const lines = getStockSlotLineBounds(base);
  const tileLimit = input.observations.reduce<{ bottom: number; hit: boolean }>(
    (currentLimit, _observation, index) => {
      const halfStroke = getPickerTileHalfStroke(input, index, theme);
      const tileLeft = 48 + index * TILE_WIDTH - halfStroke;
      const tileRight = 48 + (index + 1) * TILE_WIDTH + halfStroke;
      if (!_overlapsRangeX(lines, tileLeft, tileRight)) {
        return currentLimit;
      }
      return {
        bottom: Math.min(currentLimit.bottom, TILE_Y - halfStroke),
        hit: true,
      };
    },
    { bottom: STOCK_TEXT_CANVAS.height, hit: false },
  );
  const hitsResultCard = _overlapsRangeX(
    lines,
    RESULT_CARD_X - BOX_HALF_STROKE,
    RESULT_CARD_X + RESULT_CARD_WIDTH + 25 + BOX_HALF_STROKE,
  );
  const bottom = Math.min(
    tileLimit.bottom,
    hitsResultCard ? RESULT_CARD_Y - BOX_HALF_STROKE : STOCK_TEXT_CANVAS.height,
  );
  const boxNeighbor = tileLimit.hit
    ? createPickerNeighbor("observations.0.tile", "sketch.box")
    : hitsResultCard
      ? createPickerNeighbor("derivedResult.card", "sketch.box")
      : undefined;
  return { bottom, boxNeighbor };
}

function _buildHeaderSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  config: Readonly<HeaderSlotConfig>,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    GROUPED_VALUE_PICKER_ITEM,
    config.fieldPath,
    config.text,
    config.x,
    config.y,
    config.width,
    config.fontSize,
    config.maxLines,
  );
  const { bottom, boxNeighbor } = _getHeaderBottomAboveBoxes(
    input,
    base,
    theme,
  );
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
    },
    ...getPickerSlotDiagnostic({ theme, boxNeighbor }),
  };
}

function _getResultCardBounds(
  slot: WrappedTextSlot,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const radius = RESULT_CARD_CORNER * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: RESULT_CARD_WIDTH,
    height: RESULT_CARD_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: RESULT_CARD_Y,
  });
  const left = RESULT_CARD_X + BOX_HALF_STROKE + inset;
  const right = RESULT_CARD_X + RESULT_CARD_WIDTH - BOX_HALF_STROKE - inset;
  const top = RESULT_CARD_Y + BOX_HALF_STROKE;
  const bottom = RESULT_CARD_Y + RESULT_CARD_HEIGHT - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildDerivedResultSlot(
  theme: ResolvedVideoTheme,
  options: Readonly<{
    slotId: string;
    fieldPath: ReadonlyArray<string | number>;
    text: string;
    y: number;
    fontSize: 14 | 20;
  }>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      GROUPED_VALUE_PICKER_ITEM,
      options.fieldPath,
      options.text,
      660,
      options.y,
      237,
      options.fontSize,
      3,
    ),
    slotId: options.slotId,
  };
  return {
    ...base,
    availableBounds: _getResultCardBounds(base, theme),
    ...getPickerSlotDiagnostic({
      theme,
      boxNeighbor: createPickerNeighbor("derivedResult.card", "sketch.box"),
      includeTravel: true,
    }),
  };
}

/**
 * Declares `labels.entity`, `labels.field`, `rule`, and `nullPolicy` for
 * `getGroupedValuePickerTextSlots`.
 */
export function getPickerHeaderSlots({
  input,
  theme,
}: Readonly<HeaderResultOptions>): TextSlot[] {
  return [
    _buildHeaderSlot(input, theme, {
      fieldPath: ["labels", "entity"],
      text: input.labels.entity,
      x: 48,
      y: 35,
      width: 864,
      fontSize: 18,
      maxLines: 1,
    }),
    _buildHeaderSlot(input, theme, {
      fieldPath: ["labels", "field"],
      text: input.labels.field,
      x: 48,
      y: 80,
      width: 864,
      fontSize: 16,
      maxLines: 1,
    }),
    _buildHeaderSlot(input, theme, {
      fieldPath: ["rule"],
      text: getPickerSelectLabel("rule", input.rule),
      x: 48,
      y: 120,
      width: 390,
      fontSize: 14,
      maxLines: 2,
    }),
    _buildHeaderSlot(input, theme, {
      fieldPath: ["nullPolicy"],
      text: getPickerSelectLabel("nullPolicy", input.nullPolicy),
      x: 490,
      y: 120,
      width: 422,
      fontSize: 14,
      maxLines: 2,
    }),
  ];
}

/**
 * Declares `derivedResult.{label,value,unit}` for
 * `getGroupedValuePickerTextSlots`.
 */
export function getPickerDerivedResultSlots({
  input,
  theme,
}: Readonly<HeaderResultOptions>): TextSlot[] {
  const { value, result, unit } = getPickerResultDisplay(input);
  const labelSlot = _buildDerivedResultSlot(theme, {
    slotId: "derivedResult.label",
    fieldPath: ["labels", "result"],
    text: input.labels.result,
    y: 365,
    fontSize: 14,
  });
  const valueSlot = _buildDerivedResultSlot(theme, {
    slotId: "derivedResult.value",
    fieldPath: value === null ? ["labels", "missing"] : ["observations"],
    text: result,
    y: 422,
    fontSize: 20,
  });
  if (value === null) {
    return [labelSlot, valueSlot];
  }
  const unitSlot = _buildDerivedResultSlot(theme, {
    slotId: "derivedResult.unit",
    fieldPath: ["labels", input.rule === "count" ? "countUnit" : "unit"],
    text: unit,
    y: 495,
    fontSize: 14,
  });
  return [labelSlot, valueSlot, unitSlot];
}
