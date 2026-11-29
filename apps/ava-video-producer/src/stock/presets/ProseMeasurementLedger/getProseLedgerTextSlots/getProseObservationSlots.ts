import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { getSentenceGlyphsFromInput } from "../getSentenceGlyphsFromInput";
import {
  createProseLedgerNeighbor,
  getProseObservationBoxBounds,
  getProseObservationBoxOrigin,
  getProseSlotDiagnostic,
  OBSERVATION_BOX_HEIGHT,
  OBSERVATION_BOX_RADIUS,
  OBSERVATION_BOX_WIDTH,
  OBSERVATION_HALF_STROKE,
  OBSERVATION_LABEL_OFFSET_Y,
  OBSERVATION_MOVING_OFFSET_Y,
  OBSERVATION_TEXT_INSET_X,
  OBSERVATION_TEXT_WIDTH,
  OBSERVATION_VALUE_OFFSET_Y,
  PROSE_LEDGER_ITEM,
  SENTENCE_X,
  TRAVEL_ORIGIN_MAX_X,
  TRAVEL_ORIGIN_Y,
  type ProseLedgerDiagnostic,
} from "../ProseLedgerTextGeometry";
import { roleMessages } from "../ProseMeasurementLedger.controls";
import {
  ProseSemanticRoles,
  type ProseSemanticRole,
} from "../ProseSemanticRoles";
import type { TextBounds } from "../../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProseMeasurementLedger.schema";

type ObservationSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type RoleSlotBuildOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  glyphs: ReturnType<typeof getSentenceGlyphsFromInput>;
  role: ProseSemanticRole;
  index: number;
};

function _getOriginX(
  input: Readonly<Input>,
  glyphs: ReturnType<typeof getSentenceGlyphsFromInput>,
  fragmentIndex: number,
): number {
  const fragment = input.fragments[fragmentIndex];
  const start =
    input.fragments.slice(0, fragmentIndex).reduce((total, item) => {
      return total + item.text.length;
    }, 0) + fragment.contentStart;
  const origin = glyphs.find((glyph) => {
    return glyph.end > start;
  });
  return Math.min(origin ? origin.x : SENTENCE_X, TRAVEL_ORIGIN_MAX_X);
}

function _getRoundedCardBounds(
  slot: WrappedTextSlot,
  boxX: number,
  boxY: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const box = getProseObservationBoxBounds(boxX, boxY);
  const radius = OBSERVATION_BOX_RADIUS * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: OBSERVATION_BOX_WIDTH,
    height: OBSERVATION_BOX_HEIGHT,
    radius,
    stroke: OBSERVATION_HALF_STROKE,
    top: boxY,
  });
  const x = Math.max(box.x, boxX + inset);
  const right = Math.min(
    box.x + box.width,
    boxX + OBSERVATION_BOX_WIDTH - inset,
  );
  return {
    x,
    y: box.y,
    width: Math.max(0.01, right - x),
    height: box.height,
  };
}

function _clampValueAtOrigin(
  valueSlot: WrappedTextSlot,
  originPaint: TextBounds | undefined,
  movingPaint: TextBounds | undefined,
): WrappedTextSlot {
  if (!originPaint) {
    return valueSlot;
  }
  const baseBounds = valueSlot.availableBounds ?? STOCK_TEXT_CANVAS;
  const shouldClampTop =
    movingPaint !== undefined && originPaint.yMin < movingPaint.yMax;
  const clampedTop = shouldClampTop
    ? Math.max(baseBounds.y, movingPaint.yMax + (valueSlot.y - TRAVEL_ORIGIN_Y))
    : baseBounds.y;
  const verticalBounds = shouldClampTop
    ? {
        ...baseBounds,
        y: clampedTop,
        height: Math.max(0.01, baseBounds.y + baseBounds.height - clampedTop),
      }
    : baseBounds;
  const overflowLeft = Math.max(0, -originPaint.xMin);
  const overflowRight = Math.max(0, originPaint.xMax - STOCK_TEXT_CANVAS.width);
  const clampedX = verticalBounds.x + overflowLeft;
  const clampedRight = verticalBounds.x + verticalBounds.width - overflowRight;
  const bounds =
    overflowLeft > 0 || overflowRight > 0
      ? {
          ...verticalBounds,
          x: clampedX,
          width: Math.max(0.01, clampedRight - clampedX),
        }
      : verticalBounds;
  return { ...valueSlot, availableBounds: bounds };
}

function _applyTravelOriginClearance(
  movingLabel: WrappedTextSlot,
  valueSlot: WrappedTextSlot,
  originX: number,
  boxY: number,
  theme: ResolvedVideoTheme,
): [WrappedTextSlot, WrappedTextSlot] {
  const settledBounds = _getRoundedCardBounds(
    {
      ...movingLabel,
      x: valueSlot.x,
      y: valueSlot.y + OBSERVATION_MOVING_OFFSET_Y,
    },
    valueSlot.x - OBSERVATION_TEXT_INSET_X,
    boxY,
    theme,
  );
  const deltaX = movingLabel.x - valueSlot.x;
  const insetLeft = Math.max(0, settledBounds.x + deltaX);
  const insetRight = Math.min(
    STOCK_TEXT_CANVAS.width,
    settledBounds.x + settledBounds.width + deltaX,
  );
  const originPaint = getStockTextPaint({
    ...valueSlot,
    x: originX,
    y: TRAVEL_ORIGIN_Y,
  });
  const movingBottom = originPaint
    ? Math.min(STOCK_TEXT_CANVAS.height, originPaint.yMin)
    : STOCK_TEXT_CANVAS.height;
  return [
    {
      ...movingLabel,
      availableBounds: {
        x: insetLeft,
        y: 0,
        width: Math.max(0.01, insetRight - insetLeft),
        height: Math.max(0.01, movingBottom),
      },
    },
    _clampValueAtOrigin(valueSlot, originPaint, getStockTextPaint(movingLabel)),
  ];
}

function _createRoleCardSlot({
  theme,
  fieldPath,
  text,
  slotId,
  x,
  y,
  fontSize,
  maxLines,
  diagnostic,
}: Readonly<{
  theme: ResolvedVideoTheme;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  slotId: string;
  x: number;
  y: number;
  fontSize: 12 | 16;
  maxLines: number;
  diagnostic: ProseLedgerDiagnostic | undefined;
}>): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      PROSE_LEDGER_ITEM,
      fieldPath,
      text,
      x,
      y,
      OBSERVATION_TEXT_WIDTH,
      fontSize,
      maxLines,
    ),
    slotId,
    ...diagnostic,
  };
}

type BaseRoleSlotParams = {
  theme: ResolvedVideoTheme;
  role: ProseSemanticRole;
  fragmentIndex: number;
  value: string;
  boxX: number;
  boxY: number;
  originX: number;
  diagnostic: ProseLedgerDiagnostic | undefined;
};

function _createBaseRoleSlots(
  params: Readonly<BaseRoleSlotParams>,
): [WrappedTextSlot, WrappedTextSlot, WrappedTextSlot] {
  const { theme, role, fragmentIndex, value, boxX, boxY, originX, diagnostic } =
    params;
  const labelText = roleMessages[role].message;
  const roleField = ["fragments", fragmentIndex, "role"];
  const textField = ["fragments", fragmentIndex, "text"];
  const x = boxX + OBSERVATION_TEXT_INSET_X;
  const label = _createRoleCardSlot({
    theme,
    fieldPath: roleField,
    text: labelText,
    slotId: `observations.${role}.label`,
    x,
    y: boxY + OBSERVATION_LABEL_OFFSET_Y,
    fontSize: 12,
    maxLines: 1,
    diagnostic,
  });
  const moving = _createRoleCardSlot({
    theme,
    fieldPath: roleField,
    text: labelText,
    slotId: `observations.${role}.movingLabel`,
    x: originX,
    y: TRAVEL_ORIGIN_Y + OBSERVATION_MOVING_OFFSET_Y,
    fontSize: 12,
    maxLines: 1,
    diagnostic,
  });
  const valueSlot = _createRoleCardSlot({
    theme,
    fieldPath: textField,
    text: value,
    slotId: `observations.${role}.value`,
    x,
    y: boxY + OBSERVATION_VALUE_OFFSET_Y,
    fontSize: 16,
    maxLines: 3,
    diagnostic,
  });
  return [label, moving, valueSlot];
}

function _getRoleSlotParams({
  input,
  theme,
  glyphs,
  role,
  index,
}: Readonly<RoleSlotBuildOptions>): BaseRoleSlotParams {
  const fragmentIndex = input.fragments.findIndex(propEq("role", role));
  const fragment = input.fragments[fragmentIndex];
  const value = fragment.text
    .slice(fragment.contentStart, fragment.contentEnd)
    .trim();
  const originX = _getOriginX(input, glyphs, fragmentIndex);
  const { x: boxX, y: boxY } = getProseObservationBoxOrigin(index);
  const diagnostic = getProseSlotDiagnostic({
    theme,
    neighbor: createProseLedgerNeighbor(
      `observations.${role}.frame`,
      "sketch.box",
    ),
    includeBox: true,
    includeTravel: true,
    includeTempo: true,
  });
  return { theme, role, fragmentIndex, value, boxX, boxY, originX, diagnostic };
}

function _buildRoleObservationSlots(
  options: Readonly<RoleSlotBuildOptions>,
): WrappedTextSlot[] {
  const params = _getRoleSlotParams(options);
  const { theme, boxX, boxY, originX } = params;
  const [baseLabel, baseMoving, baseValue] = _createBaseRoleSlots(params);
  const boxedValue = {
    ...baseValue,
    availableBounds: _getRoundedCardBounds(baseValue, boxX, boxY, theme),
  };
  const [movingLabel, valueSlot] = _applyTravelOriginClearance(
    baseMoving,
    boxedValue,
    originX,
    boxY,
    theme,
  );
  return [
    {
      ...baseLabel,
      availableBounds: _getRoundedCardBounds(baseLabel, boxX, boxY, theme),
    },
    movingLabel,
    valueSlot,
  ];
}

/**
 * Declares all 18 observation card label, moving-caption, and extracted-value
 * slots with rounded-frame and travel-rail clearance for
 * `getProseLedgerTextSlots`.
 */
export function getProseObservationSlots({
  input,
  theme,
}: Readonly<ObservationSlotsOptions>): WrappedTextSlot[] {
  const glyphs = getSentenceGlyphsFromInput(input, theme);
  return ProseSemanticRoles.values.flatMap((role, index) => {
    return _buildRoleObservationSlots({ input, theme, glyphs, role, index });
  });
}
