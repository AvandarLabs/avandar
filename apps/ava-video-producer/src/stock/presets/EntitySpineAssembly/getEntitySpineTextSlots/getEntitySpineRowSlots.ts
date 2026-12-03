import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createSpineNeighbor,
  ENTITY_SPINE_ITEM,
  getEntityAggregateSum,
  getSpineSlotDiagnostic,
  SPINE_CORNER,
  SPINE_HEIGHT,
  SPINE_MISSING_SHIFT_X,
  SPINE_RESULT_X,
  SPINE_SETTLED_X,
  SPINE_START_X_BASE,
  SPINE_START_X_STEP,
  SPINE_WIDTH,
  SPINE_Y_BASE,
  SPINE_Y_STEP,
} from "../EntitySpineTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EntitySpineAssembly.schema";

type RowSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getSpineRowBounds(
  slot: TextSlot,
  rowY: number,
  theme: ResolvedVideoTheme,
  rightTravelReserve = 0,
  startSlideDx = 0,
): StockTextRectangle {
  const radius = SPINE_CORNER * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: SPINE_WIDTH,
    height: SPINE_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: rowY,
  });
  const left = SPINE_SETTLED_X + BOX_HALF_STROKE + inset;
  const cardRight =
    SPINE_SETTLED_X +
    SPINE_WIDTH -
    BOX_HALF_STROKE -
    inset -
    rightTravelReserve;
  const right = Math.min(cardRight, STOCK_TEXT_CANVAS.width - startSlideDx);
  const top = rowY + BOX_HALF_STROKE;
  const bottom = rowY + SPINE_HEIGHT - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildRowResultSlot(
  input: Readonly<Input>,
  entityIndex: number,
  rowY: number,
  value: number | undefined,
  theme: ResolvedVideoTheme,
): TextSlot {
  const isMissing = value === undefined;
  return {
    ...getStockLabelSlot(
      theme,
      ENTITY_SPINE_ITEM,
      isMissing ? ["field", "missingLabel"] : ["entities", entityIndex],
      isMissing ? input.field.missingLabel : String(value),
      SPINE_RESULT_X,
      rowY + 18,
      195,
      14,
      4,
    ),
    slotId: `entities.${entityIndex}.result`,
  };
}

function _buildRowBaseSlots(
  input: Readonly<Input>,
  entity: Input["entities"][number],
  entityIndex: number,
  rowY: number,
  value: number | undefined,
  theme: ResolvedVideoTheme,
): [TextSlot, TextSlot, TextSlot] {
  const labelBase = getStockLabelSlot(
    theme,
    ENTITY_SPINE_ITEM,
    ["entities", entityIndex, "label"],
    entity.label,
    SPINE_SETTLED_X + 15,
    rowY + 18,
    200,
    14,
    3,
  );
  const idBase = getLiteralDataTextSlot({
    theme,
    item: ENTITY_SPINE_ITEM,
    slotId: `entities.${entityIndex}.id`,
    fieldPath: ["entities", entityIndex, "id"],
    text: entity.id,
    x: SPINE_SETTLED_X + 15,
    y: rowY + 75,
    width: SPINE_WIDTH - 15,
  });
  return [
    labelBase,
    idBase,
    _buildRowResultSlot(input, entityIndex, rowY, value, theme),
  ];
}

function _buildOneRowSlots(
  input: Readonly<Input>,
  entity: Input["entities"][number],
  entityIndex: number,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const rowY = SPINE_Y_BASE + entityIndex * SPINE_Y_STEP;
  const value = getEntityAggregateSum(input, entity.id);
  const diagnostic = getSpineSlotDiagnostic({
    theme,
    boxNeighbor: createSpineNeighbor(
      `entities.${entityIndex}.row`,
      "sketch.box",
    ),
    shapeNeighbor:
      input.showSourceRows && value !== undefined
        ? createSpineNeighbor(
            `entities.${entityIndex}.connector`,
            "sketch.shape",
          )
        : undefined,
    includeTravel: true,
  });
  const baseSlots = _buildRowBaseSlots(
    input,
    entity,
    entityIndex,
    rowY,
    value,
    theme,
  );
  const startSlideDx =
    SPINE_START_X_BASE + entityIndex * SPINE_START_X_STEP - SPINE_SETTLED_X;
  return baseSlots.map((slot, slotIndex) => {
    const reserve =
      slotIndex === 2 && value === undefined ? SPINE_MISSING_SHIFT_X : 0;
    const slideDx = slotIndex < 2 ? startSlideDx : 0;
    return {
      ...slot,
      availableBounds: _getSpineRowBounds(slot, rowY, theme, reserve, slideDx),
      ...diagnostic,
    };
  });
}

/**
 * Declares `entities.<index>.{label,id,result}` slots for
 * `getEntitySpineTextSlots`.
 */
export function getEntitySpineRowSlots({
  input,
  theme,
}: Readonly<RowSlotsOptions>): TextSlot[] {
  return input.entities.flatMap((entity, entityIndex) => {
    return _buildOneRowSlots(input, entity, entityIndex, theme);
  });
}
