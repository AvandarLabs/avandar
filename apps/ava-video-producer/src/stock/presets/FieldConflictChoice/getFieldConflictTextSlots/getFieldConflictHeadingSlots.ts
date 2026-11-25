import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  BRACKET_HEIGHT,
  BRACKET_RIGHT_INSET,
  CANDIDATE_HEIGHT,
  CANDIDATE_LEFT_X,
  CANDIDATE_OFFSET_Y,
  CHOICE_MARK_OFFSET_Y,
  createConflictNeighbor,
  FIELD_CONFLICT_ITEM,
  FIELD_Y_BASE,
  FIELD_Y_STEP,
  getConflictSlotDiagnostic,
  getFieldBottomGraphicY,
  getFieldTopGraphicY,
  type FieldConflictDiagnostic,
} from "../FieldConflictTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FieldConflictChoice.schema";

type FieldSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getFieldDiagnostic(
  theme: ResolvedVideoTheme,
  fieldIndex: number,
  isResolved: boolean,
  includeTravel: boolean,
): FieldConflictDiagnostic | undefined {
  return getConflictSlotDiagnostic({
    theme,
    boxNeighbor: createConflictNeighbor(
      `fields.${fieldIndex}.candidates.0.surface`,
      "sketch.box",
    ),
    shapeNeighbor: createConflictNeighbor(
      isResolved
        ? `fields.${fieldIndex}.choiceMark`
        : `fields.${fieldIndex}.reviewBracket`,
      "sketch.shape",
    ),
    includeTravel,
    includeReveal: true,
  });
}

/** Declares `recordTitle` for `getFieldConflictTextSlots`. */
export function getFieldConflictTitleSlot({
  input,
  theme,
}: Readonly<FieldSlotsOptions>): WrappedTextSlot {
  const firstField = input.fields[0];
  const isResolved = firstField.chosenSourceId !== null;
  const bottom = getFieldTopGraphicY(
    firstField,
    FIELD_Y_BASE,
    input.decisionStyle,
    theme,
  );
  const base = getStockLabelSlot(
    theme,
    FIELD_CONFLICT_ITEM,
    ["recordTitle"],
    input.recordTitle,
    44,
    52,
    872,
    24,
    2,
  );
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
    },
    ..._getFieldDiagnostic(theme, 0, isResolved, isResolved),
  };
}

function _buildFieldLabelSlot(
  input: Readonly<Input>,
  fieldIndex: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const field = input.fields[fieldIndex];
  const fieldY = FIELD_Y_BASE + fieldIndex * FIELD_Y_STEP;
  const top =
    fieldIndex === 0
      ? STOCK_TEXT_CANVAS.y
      : getFieldBottomGraphicY(
          input.fields[fieldIndex - 1],
          FIELD_Y_BASE + (fieldIndex - 1) * FIELD_Y_STEP,
          input.decisionStyle,
        );
  const bottom = getFieldTopGraphicY(field, fieldY, input.decisionStyle, theme);
  const base = getStockLabelSlot(
    theme,
    FIELD_CONFLICT_ITEM,
    ["fields", fieldIndex, "label"],
    field.label,
    44,
    fieldY + 10,
    420,
    14,
    1,
  );
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom - top),
    },
    ..._getFieldDiagnostic(
      theme,
      fieldIndex,
      field.chosenSourceId !== null,
      true,
    ),
  };
}

function _getStatusHorizontalBounds(
  base: WrappedTextSlot,
  field: Input["fields"][number],
  fieldY: number,
  input: Readonly<Input>,
): { left: number; right: number } {
  const isResolved = field.chosenSourceId !== null;
  const bracketBottom =
    fieldY +
    CANDIDATE_OFFSET_Y -
    CHOICE_MARK_OFFSET_Y +
    BRACKET_HEIGHT +
    BOX_HALF_STROKE;
  const overlapsBracketY =
    isResolved &&
    input.decisionStyle === "selection-bracket" &&
    getStockSlotLineBounds(base).some((line) => {
      return line.yMin < bracketBottom;
    });
  const left = overlapsBracketY
    ? CANDIDATE_LEFT_X + BRACKET_RIGHT_INSET + BOX_HALF_STROKE
    : STOCK_TEXT_CANVAS.x;
  const travelsFromRight =
    isResolved && field.chosenSourceId === input.sources[1].id;
  const right = travelsFromRight
    ? STOCK_TEXT_CANVAS.width - 456
    : STOCK_TEXT_CANVAS.width;
  return { left, right };
}

function _getStatusBottomY(
  input: Readonly<Input>,
  fieldIndex: number,
  theme: ResolvedVideoTheme,
): number {
  return fieldIndex + 1 < input.fields.length
    ? getFieldTopGraphicY(
        input.fields[fieldIndex + 1],
        FIELD_Y_BASE + (fieldIndex + 1) * FIELD_Y_STEP,
        input.decisionStyle,
        theme,
      )
    : STOCK_TEXT_CANVAS.height;
}

function _buildFieldStatusSlot(
  input: Readonly<Input>,
  fieldIndex: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const field = input.fields[fieldIndex];
  const fieldY = FIELD_Y_BASE + fieldIndex * FIELD_Y_STEP;
  const isResolved = field.chosenSourceId !== null;
  const key = isResolved ? "selected" : "unresolved";
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      FIELD_CONFLICT_ITEM,
      ["labels", key],
      input.labels[key],
      isResolved ? CANDIDATE_LEFT_X + 12 : 272,
      fieldY + CANDIDATE_OFFSET_Y + 81,
      392,
      12,
      1,
    ),
    slotId: `fields.${fieldIndex}.status`,
  };
  const top = fieldY + CANDIDATE_OFFSET_Y + CANDIDATE_HEIGHT + BOX_HALF_STROKE;
  const bottom = _getStatusBottomY(input, fieldIndex, theme);
  const { left, right } = _getStatusHorizontalBounds(
    base,
    field,
    fieldY,
    input,
  );
  return {
    ...base,
    availableBounds: {
      x: left,
      y: top,
      width: Math.max(0.01, right - left),
      height: Math.max(0.01, bottom - top),
    },
    ..._getFieldDiagnostic(theme, fieldIndex, isResolved, true),
  };
}

/** Declares `fields.<index>.label` and `.status` for one conflict field. */
export function getFieldConflictHeadingSlots(
  input: Readonly<Input>,
  fieldIndex: number,
  theme: ResolvedVideoTheme,
): [WrappedTextSlot, WrappedTextSlot] {
  return [
    _buildFieldLabelSlot(input, fieldIndex, theme),
    _buildFieldStatusSlot(input, fieldIndex, theme),
  ];
}
