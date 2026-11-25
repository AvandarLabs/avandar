import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createLockNeighbor,
  getLockKeyOuterRadius,
  getLockSlotDiagnostic,
  KEY_REST_Y,
  KEY_SECOND_OP_Y,
  KEY_X_BASE,
  LOCK_TILE_CORNER,
  OP_Y_BASE,
  OP_Y_STEP,
  ORDERED_LOCK_ITEM,
  REACH_START_X,
  TILE_HEIGHT,
  TILE_WIDTH,
  TRAY_X_BASE,
  TRAY_X_STEP,
} from "../OrderedLockTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OrderedLockAcquisition.schema";

type OperationOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type TileSlotContext = {
  opIndex: number;
  reqIndex: number;
  canonicalIndex: number;
  resource: Input["resources"][number];
  resourceId: string;
  theme: ResolvedVideoTheme;
};

function _buildOperationLabelSlot(
  operation: Input["operations"][number],
  opIndex: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const opY = OP_Y_BASE + opIndex * OP_Y_STEP;
  const base = getStockLabelSlot(
    theme,
    ORDERED_LOCK_ITEM,
    ["operations", opIndex, "label"],
    operation.label,
    50,
    opY + 10,
    245,
    18,
    3,
  );
  const right = REACH_START_X - BOX_HALF_STROKE;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: Math.max(0.01, right - STOCK_TEXT_CANVAS.x),
      height: STOCK_TEXT_CANVAS.height,
    },
    ...getLockSlotDiagnostic({
      theme,
      shapeNeighbor: createLockNeighbor(
        `operations.${opIndex}.reach`,
        "sketch.shape",
      ),
      includeTravel: true,
    }),
  };
}

function _buildOriginalOrderSlots(
  operation: Input["operations"][number],
  opIndex: number,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  const opY = OP_Y_BASE + opIndex * OP_Y_STEP;
  const right = TRAY_X_BASE - BOX_HALF_STROKE;
  return operation.requestedIds.map((resourceId, reqIndex) => {
    const base = getLiteralDataTextSlot({
      theme,
      item: ORDERED_LOCK_ITEM,
      slotId: `operations.${opIndex}.originalOrder.${reqIndex}`,
      fieldPath: ["operations", opIndex, "requestedIds", reqIndex],
      text: resourceId,
      x: 50,
      y: opY + 100 + reqIndex * 26,
      width: TRAY_X_BASE - 50,
    });
    return {
      ...base,
      availableBounds: {
        x: STOCK_TEXT_CANVAS.x,
        y: STOCK_TEXT_CANVAS.y,
        width: Math.max(0.01, right - STOCK_TEXT_CANVAS.x),
        height: STOCK_TEXT_CANVAS.height,
      },
      ...getLockSlotDiagnostic({
        theme,
        boxNeighbor: createLockNeighbor(
          `operations.${opIndex}.requests.0.tile`,
          "sketch.box",
        ),
        includeTravel: true,
      }),
    };
  });
}

function _getRequestTileBounds(
  slot: TextSlot,
  opIndex: number,
  canonicalIndex: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const tileX = TRAY_X_BASE + canonicalIndex * TRAY_X_STEP;
  const tileY = OP_Y_BASE + opIndex * OP_Y_STEP;
  const radius = LOCK_TILE_CORNER * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: TILE_WIDTH,
    height: TILE_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: tileY,
  });
  const left = tileX + BOX_HALF_STROKE + inset;
  const tileRight = tileX + TILE_WIDTH - BOX_HALF_STROKE - inset;
  const keyRadius = getLockKeyOuterRadius(theme);
  const paint = getStockTextPaint(slot);
  const overlapsKeyY = paint
    ? paint.yMax > KEY_REST_Y - keyRadius &&
      paint.yMin < KEY_SECOND_OP_Y + keyRadius
    : false;
  const keyLeft = KEY_X_BASE + canonicalIndex * TRAY_X_STEP - keyRadius;
  const right = overlapsKeyY ? Math.min(tileRight, keyLeft) : tileRight;
  const top = tileY + BOX_HALF_STROKE;
  const bottom = tileY + TILE_HEIGHT - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildRequestTileLabelSlot(
  context: Readonly<TileSlotContext>,
  tileX: number,
  tileY: number,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      ORDERED_LOCK_ITEM,
      ["resources", context.canonicalIndex, "label"],
      context.resource.label,
      tileX + 12,
      tileY + 20,
      176,
      14,
      3,
    ),
    slotId: `operations.${context.opIndex}.requests.${context.reqIndex}.label`,
  };
  return {
    ...base,
    availableBounds: _getRequestTileBounds(
      base,
      context.opIndex,
      context.canonicalIndex,
      context.theme,
    ),
  };
}

function _buildRequestTileIdSlot(
  context: Readonly<TileSlotContext>,
  tileX: number,
  tileY: number,
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme: context.theme,
    item: ORDERED_LOCK_ITEM,
    slotId: `operations.${context.opIndex}.requests.${context.reqIndex}.id`,
    fieldPath: [
      "operations",
      context.opIndex,
      "requestedIds",
      context.reqIndex,
    ],
    text: context.resourceId,
    x: tileX + 12,
    y: tileY + 82,
    width: TILE_WIDTH - 12,
  });
  return {
    ...base,
    availableBounds: _getRequestTileBounds(
      base,
      context.opIndex,
      context.canonicalIndex,
      context.theme,
    ),
  };
}

function _buildRequestTileSlots(
  context: Readonly<TileSlotContext>,
): TextSlot[] {
  const tileX = TRAY_X_BASE + context.canonicalIndex * TRAY_X_STEP;
  const tileY = OP_Y_BASE + context.opIndex * OP_Y_STEP;
  const diagnostic = getLockSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createLockNeighbor(
      `operations.${context.opIndex}.requests.${context.reqIndex}.tile`,
      "sketch.box",
    ),
    shapeNeighbor: createLockNeighbor(
      `resources.${context.canonicalIndex}.key`,
      "sketch.shape",
    ),
    includeTravel: true,
  });
  return [
    { ..._buildRequestTileLabelSlot(context, tileX, tileY), ...diagnostic },
    { ..._buildRequestTileIdSlot(context, tileX, tileY), ...diagnostic },
  ];
}

/**
 * Declares operation labels, optional original-order literals, and settled
 * request tile slots for `getOrderedLockTextSlots`.
 */
export function getOrderedLockOperationSlots({
  input,
  theme,
}: Readonly<OperationOptions>): TextSlot[] {
  return input.operations.flatMap((operation, opIndex) => {
    const originalOrder = input.showOriginalOrder
      ? _buildOriginalOrderSlots(operation, opIndex, theme)
      : [];
    const requests = operation.requestedIds.flatMap((resourceId, reqIndex) => {
      const canonicalIndex = input.resources.findIndex(
        propEq("id", resourceId),
      );
      return _buildRequestTileSlots({
        opIndex,
        reqIndex,
        canonicalIndex,
        resource: input.resources[canonicalIndex],
        resourceId,
        theme,
      });
    });
    return [
      _buildOperationLabelSlot(operation, opIndex, theme),
      ...originalOrder,
      ...requests,
    ];
  });
}
