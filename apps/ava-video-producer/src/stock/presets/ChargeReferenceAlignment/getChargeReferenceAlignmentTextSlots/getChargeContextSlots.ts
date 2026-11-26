import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CHARGE_ALIGNMENT_ITEM,
  CHARGE_UNIT_HALF_STROKE,
  createChargeNeighbor,
  getChargeSlotDiagnostic,
  type ChargeFramePose,
  type ChargeThemeMetrics,
} from "../ChargeReferenceAlignmentTextGeometry";
import { CONTEXT_FIELDS } from "../CONTEXT_FIELDS.constants";
import { getChargeObstacleBoxes } from "./getChargeObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChargeReferenceAlignment.schema";

/** Shared context for charge alignment slot builders. */
export type ChargeBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ChargeFramePose[];
  metrics: ChargeThemeMetrics;
};

/** ViewBox edges used as the outer clearance frame for static labels. */
export const CHARGE_CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _shiftObstacleByY(
  obstacle: Readonly<StockObstacleBox>,
  deltaY: number,
): StockObstacleBox {
  return {
    xMin: obstacle.xMin,
    xMax: obstacle.xMax,
    yMin: obstacle.yMin - deltaY,
    yMax: obstacle.yMax - deltaY,
  };
}

function _getSingleLineBands(slot: SingleLineTextSlot): StockSlotLineBox[] {
  const paint = getStockTextPaint(slot);
  return paint ? [paint] : [];
}

function _getWindowContainerEdges(
  slot: SingleLineTextSlot,
  rectX: number,
  rectY: number,
  chipRadius: number,
): StockBoundsEdges {
  const half = CHARGE_UNIT_HALF_STROKE;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 330,
    height: 31,
    radius: chipRadius,
    stroke: half,
    top: rectY,
  });
  return {
    left: rectX + half + inset,
    top: rectY + half,
    right: rectX + 330 - half - inset,
    bottom: rectY + 31 - half,
  };
}

function _createLiteralSlot(
  theme: ResolvedVideoTheme,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
): SingleLineTextSlot {
  const dataRole = theme.semantic.text.graphic.data;
  return {
    item: CHARGE_ALIGNMENT_ITEM,
    slotId: fieldPath.join("."),
    fieldPath,
    tokenPath: "text.graphic.data",
    role: dataRole,
    fontSize: dataRole.fontSize,
    text,
    x,
    y,
    width: 310,
    policy: "single-line",
    displayPolicy: "literal-data",
    classicValidation: { policy: "unbounded" },
  };
}

function _buildFieldLabelSlot(
  context: Readonly<ChargeBuildContext>,
  copyKey: (typeof CONTEXT_FIELDS)[number][1],
  index: number,
): WrappedTextSlot {
  const { input, theme, timeline } = context;
  const y = 130 + 42 * index;
  const baseSlot = getStockLabelSlot(
    theme,
    CHARGE_ALIGNMENT_ITEM,
    ["copy", copyKey],
    input.copy[copyKey],
    30,
    y + 13,
    205,
    12,
    2,
  );
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = timeline.flatMap((pose) => {
    return getChargeObstacleBoxes({ input, pose });
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: CHARGE_CANVAS_EDGES,
      obstacles,
    }),
    ...getChargeSlotDiagnostic({
      theme,
      boxNeighbor: createChargeNeighbor("invoice.window", "sketch.box"),
      motionNeighbor: createChargeNeighbor(
        "context.registration",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getWindowDiagnostic(
  theme: ResolvedVideoTheme,
  windowId: string,
  isRowMatched: boolean,
): ReturnType<typeof getChargeSlotDiagnostic> {
  return getChargeSlotDiagnostic({
    theme,
    boxNeighbor: createChargeNeighbor(windowId, "sketch.box"),
    shapeNeighbor: !isRowMatched
      ? createChargeNeighbor("mismatch.notch", "sketch.shape")
      : undefined,
    motionNeighbor: createChargeNeighbor(
      "context.registration",
      "motion.travel.easing",
    ),
  });
}

function _buildInvoiceLiteralSlot(
  context: Readonly<ChargeBuildContext>,
  field: (typeof CONTEXT_FIELDS)[number][0],
  index: number,
): SingleLineTextSlot {
  const { input, theme, timeline, metrics } = context;
  const y = 130 + 42 * index;
  const baseSlot = _createLiteralSlot(
    theme,
    ["invoice", field],
    String(input.invoice[field]),
    260,
    y + 13,
  );
  const container = _getWindowContainerEdges(
    baseSlot,
    250,
    y - 7,
    metrics.chipRadius,
  );
  const bands = _getSingleLineBands(baseSlot);
  const obstacles = timeline.flatMap((pose) => {
    return getChargeObstacleBoxes({ input, pose, excludeInvoiceIndex: index });
  });
  const isRowMatched = input.invoice[field] === input.reference[field];
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: container,
      obstacles,
    }),
    ..._getWindowDiagnostic(theme, "invoice.window", isRowMatched),
  };
}

function _getReferenceAvailableBounds(
  context: Readonly<ChargeBuildContext>,
  baseSlot: SingleLineTextSlot,
  index: number,
  settledY: number,
): StockTextRectangle {
  const { input, timeline, metrics } = context;
  const ownEdges = _getWindowContainerEdges(
    baseSlot,
    600,
    settledY - 7,
    metrics.chipRadius,
  );
  const ownRect: StockTextRectangle = {
    x: ownEdges.left,
    y: ownEdges.top,
    width: Math.max(0.01, ownEdges.right - ownEdges.left),
    height: Math.max(0.01, ownEdges.bottom - ownEdges.top),
  };
  const bands = _getSingleLineBands(baseSlot);
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const deltaY = pose.rows[index].referenceY - settledY;
    const poseEdges: StockBoundsEdges = {
      left: Math.max(ownEdges.left, 0),
      top: Math.max(ownEdges.top, -deltaY),
      right: Math.min(ownEdges.right, STOCK_TEXT_CANVAS.width),
      bottom: Math.min(ownEdges.bottom, STOCK_TEXT_CANVAS.height - deltaY),
    };
    const obstacles = getChargeObstacleBoxes({
      input,
      pose,
      excludeReferenceIndex: index,
    }).map((obstacle) => {
      return _shiftObstacleByY(obstacle, deltaY);
    });
    const poseBounds = getBoundsClearedOfObstacles({
      bands,
      initial: poseEdges,
      obstacles,
    });
    return getIntersectedStockBounds(current, poseBounds);
  }, ownRect);
}

function _buildReferenceLiteralSlot(
  context: Readonly<ChargeBuildContext>,
  field: (typeof CONTEXT_FIELDS)[number][0],
  index: number,
): SingleLineTextSlot {
  const { input, theme } = context;
  const y = 130 + 42 * index;
  const isRowMatched = input.invoice[field] === input.reference[field];
  const settledY = y + (isRowMatched ? 0 : 8);
  const baseSlot = _createLiteralSlot(
    theme,
    ["reference", field],
    String(input.reference[field]),
    610,
    settledY + 13,
  );
  return {
    ...baseSlot,
    availableBounds: _getReferenceAvailableBounds(
      context,
      baseSlot,
      index,
      settledY,
    ),
    ..._getWindowDiagnostic(theme, "reference.window", isRowMatched),
  };
}

/** Declares row labels and invoice/reference literal slots for all 5 fields. */
export function getChargeContextSlots(
  context: Readonly<ChargeBuildContext>,
): TextSlot[] {
  return CONTEXT_FIELDS.flatMap(([field, copyKey], index) => {
    return [
      _buildFieldLabelSlot(context, copyKey, index),
      _buildInvoiceLiteralSlot(context, field, index),
      _buildReferenceLiteralSlot(context, field, index),
    ];
  });
}
