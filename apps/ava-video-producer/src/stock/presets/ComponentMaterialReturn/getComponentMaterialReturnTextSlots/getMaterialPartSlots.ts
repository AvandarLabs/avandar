import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createMaterialNeighbor,
  getMaterialSlotDiagnostic,
  MATERIAL_RETURN_ITEM,
  MATERIAL_UNIT_HALF_STROKE,
  type MaterialFramePose,
  type MaterialPoint,
  type MaterialThemeMetrics,
} from "../ComponentMaterialReturnTextGeometry";
import { getMaterialEndpointsFromInput } from "../getMaterialEndpointsFromInput";
import { getMaterialItemsFromInput } from "../getMaterialItemsFromInput";
import {
  getMaterialOperatorObstacles,
  getMaterialOutputShellBorders,
  getMaterialPartBox,
  getMaterialShellAndBinObstacles,
} from "./getMaterialObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ComponentMaterialReturn.schema";

/** Shared context for building material return text slots. */
export type MaterialSlotContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<MaterialThemeMetrics>;
  timeline: readonly MaterialFramePose[];
  assembled: number;
};

type RoundedBoxSpec = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  stroke: number;
}>;

function _rectToEdges(rect: Readonly<StockTextRectangle>): StockBoundsEdges {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}

function _shiftBox(
  box: Readonly<StockObstacleBox>,
  deltaX: number,
  deltaY: number,
): StockObstacleBox {
  return {
    xMin: box.xMin - deltaX,
    xMax: box.xMax - deltaX,
    yMin: box.yMin - deltaY,
    yMax: box.yMax - deltaY,
  };
}

function _getRoundedInnerRect(
  slot: WrappedTextSlot,
  box: RoundedBoxSpec,
): StockTextRectangle {
  const totalInset =
    box.stroke +
    getRoundedRectInsetFromTextSlot({
      slot,
      width: box.width,
      height: box.height,
      radius: box.radius,
      stroke: box.stroke,
      top: box.y,
    });
  return {
    x: box.x + totalInset,
    y: box.y + box.stroke,
    width: Math.max(0.01, box.width - totalInset * 2),
    height: Math.max(0.01, box.height - box.stroke * 2),
  };
}

function _getPoseObstaclesForPart(
  context: Readonly<MaterialSlotContext>,
  pose: Readonly<MaterialFramePose>,
  index: number,
  deltaX: number,
  deltaY: number,
): StockObstacleBox[] {
  const { input, metrics, assembled } = context;
  const shells = getMaterialShellAndBinObstacles(input, metrics, pose.lidOpen);
  const outputBorders =
    assembled > 0 && pose.quantitiesVisible
      ? getMaterialOutputShellBorders(metrics)
      : [];
  const operator = getMaterialOperatorObstacles(pose, metrics);
  const otherParts = pose.parts.flatMap((partPoint, otherIndex) => {
    return otherIndex === index ? [] : [getMaterialPartBox(partPoint)];
  });
  return [...shells, ...outputBorders, ...operator, ...otherParts].map(
    (box) => {
      return _shiftBox(box, deltaX, deltaY);
    },
  );
}

function _getShellInnerForPart(
  context: Readonly<MaterialSlotContext>,
  base: WrappedTextSlot,
  index: number,
): StockTextRectangle | undefined {
  const destination = getMaterialEndpointsFromInput({
    input: context.input,
    index,
  }).destination;
  if (destination !== "output" || context.assembled <= 0) {
    return undefined;
  }
  return _getRoundedInnerRect(base, {
    x: 408,
    y: 288,
    width: 305,
    height: 48,
    radius: context.metrics.shellRadius,
    stroke: context.metrics.emphasisHalf,
  });
}

function _clearPartAcrossPoses(
  context: Readonly<MaterialSlotContext>,
  base: WrappedTextSlot,
  index: number,
  settled: MaterialPoint,
  partInner: Readonly<StockTextRectangle>,
): StockTextRectangle {
  const bands = getStockSlotLineBounds(base);
  const shellInner = _getShellInnerForPart(context, base, index);
  return context.timeline.reduce<StockTextRectangle>((current, pose) => {
    const own = pose.parts[index];
    const deltaX = own.x - settled.x;
    const deltaY = own.y - settled.y;
    const canvasRect: StockTextRectangle = {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    };
    const inCanvas = getIntersectedStockBounds(partInner, canvasRect);
    const initialRect =
      shellInner && pose.quantitiesVisible
        ? getIntersectedStockBounds(inCanvas, shellInner)
        : inCanvas;
    const cleared = getBoundsClearedOfObstacles({
      bands,
      initial: _rectToEdges(initialRect),
      obstacles: _getPoseObstaclesForPart(context, pose, index, deltaX, deltaY),
    });
    return getIntersectedStockBounds(current, cleared);
  }, partInner);
}

function _createPartBaseSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  settled: MaterialPoint,
  index: number,
): WrappedTextSlot {
  const fieldPath =
    index < input.parts.length
      ? (["parts", index] as const)
      : (["replacementInputs", index - input.parts.length] as const);
  return {
    ...getStockLabelSlot(
      theme,
      MATERIAL_RETURN_ITEM,
      fieldPath,
      String(index + 1),
      settled.x + 4,
      settled.y + 16,
      20,
      12,
      1,
    ),
    slotId: `items.${index}.ordinal`,
  };
}

function _buildPartOrdinalSlot(
  context: Readonly<MaterialSlotContext>,
  item: ReturnType<typeof getMaterialItemsFromInput>[number],
  index: number,
): WrappedTextSlot {
  const { input, theme, metrics, timeline } = context;
  const settled = timeline[timeline.length - 1].parts[index];
  const base = _createPartBaseSlot(input, theme, settled, index);
  const partInner = _getRoundedInnerRect(base, {
    x: settled.x,
    y: settled.y,
    width: 24,
    height: 24,
    radius:
      item.origin === "replacement"
        ? metrics.replacementRadius
        : metrics.sourceRadius,
    stroke: MATERIAL_UNIT_HALF_STROKE,
  });
  return {
    ...base,
    availableBounds: _clearPartAcrossPoses(
      context,
      base,
      index,
      settled,
      partInner,
    ),
    ...getMaterialSlotDiagnostic({
      theme,
      boxNeighbor: createMaterialNeighbor(`items.${index}.box`, "sketch.box"),
      shapeNeighbor: createMaterialNeighbor("operator.body", "sketch.shape"),
      motionKinds: ["reveal", "travel"],
      motionNeighbor: createMaterialNeighbor(
        `items.${index}.travel`,
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares numbered part-box ordinal slots with per-pose clearance. */
export function getMaterialPartSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  return getMaterialItemsFromInput(context.input).map((item, index) => {
    return _buildPartOrdinalSlot(context, item, index);
  });
}
