import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  PRIORITY_INSERTION_ITEM,
  PRIORITY_UNIT_HALF_STROKE,
  createPriorityNeighbor,
  getPrioritySlotDiagnostic,
  type PriorityFramePose,
  type PriorityThemeMetrics,
} from "../PriorityInsertionTextGeometry";
import { getPriorityForegroundCardObstacles } from "./getPriorityObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PriorityInsertion.schema";

/** Shared theme, timeline, and corner radii for Priority Insertion slots. */
export type PriorityBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly PriorityFramePose[];
  metrics: Readonly<PriorityThemeMetrics>;
};

type MovingCardSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  baseCardX: number;
  baseCardY: number;
  queueIndex?: number;
  isVisible: (pose: Readonly<PriorityFramePose>) => boolean;
  getPoseOrigin: (pose: Readonly<PriorityFramePose>) => {
    cardX: number;
    cardY: number;
  };
};

function _shiftBoxes(
  boxes: readonly StockObstacleBox[],
  deltaX: number,
  deltaY: number,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

function _getCardInnerRect(
  baseSlot: WrappedTextSlot,
  baseCardX: number,
  baseCardY: number,
  cardRadius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 360,
    height: 48,
    radius: cardRadius,
    stroke: PRIORITY_UNIT_HALF_STROKE,
    top: baseCardY,
  });
  return {
    x: baseCardX + PRIORITY_UNIT_HALF_STROKE + inset,
    y: baseCardY + PRIORITY_UNIT_HALF_STROKE,
    width: Math.max(0.01, 360 - (PRIORITY_UNIT_HALF_STROKE + inset) * 2),
    height: Math.max(0.01, 48 - PRIORITY_UNIT_HALF_STROKE * 2),
  };
}

function _getMovingCardContainer(
  baseSlot: WrappedTextSlot,
  spec: Readonly<MovingCardSpec>,
  visiblePoses: readonly PriorityFramePose[],
  cardRadius: number,
): StockTextRectangle {
  const innerRect = _getCardInnerRect(
    baseSlot,
    spec.baseCardX,
    spec.baseCardY,
    cardRadius,
  );
  return visiblePoses.reduce<StockTextRectangle>((current, pose) => {
    const { cardX, cardY } = spec.getPoseOrigin(pose);
    return getIntersectedStockBounds(current, {
      x: -(cardX - spec.baseCardX),
      y: -(cardY - spec.baseCardY),
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, innerRect);
}

function _getMovingCardObstacles(
  spec: Readonly<MovingCardSpec>,
  visiblePoses: readonly PriorityFramePose[],
): StockObstacleBox[] {
  const queueIndex = spec.queueIndex;
  if (queueIndex === undefined) {
    return [];
  }
  return visiblePoses.flatMap((pose) => {
    const { cardX, cardY } = spec.getPoseOrigin(pose);
    return _shiftBoxes(
      getPriorityForegroundCardObstacles(pose, queueIndex),
      cardX - spec.baseCardX,
      cardY - spec.baseCardY,
    );
  });
}

function _getCardDiagnostic(
  theme: ResolvedVideoTheme,
  slotId: string,
): ReturnType<typeof getPrioritySlotDiagnostic> {
  return getPrioritySlotDiagnostic({
    theme,
    boxNeighbor: createPriorityNeighbor(`${slotId}.card`, "sketch.box"),
    motionNeighbor: createPriorityNeighbor(
      "queue.travel",
      "motion.travel.easing",
    ),
  });
}

function _buildMovingCardSlot(
  context: Readonly<PriorityBuildContext>,
  spec: Readonly<MovingCardSpec>,
): WrappedTextSlot {
  const { theme, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PRIORITY_INSERTION_ITEM,
      spec.fieldPath,
      spec.text,
      spec.baseCardX + 16,
      spec.baseCardY + 19,
      328,
      14,
      2,
    ),
    slotId: spec.slotId,
  };
  const visiblePoses = timeline.filter(spec.isVisible);
  const container = _getMovingCardContainer(
    baseSlot,
    spec,
    visiblePoses,
    metrics.cardRadius,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles: _getMovingCardObstacles(spec, visiblePoses),
    }),
    ..._getCardDiagnostic(theme, spec.slotId),
  };
}

/** Declares moving queue card and incoming priority card text slots. */
export function getPriorityCardSlots(
  context: Readonly<PriorityBuildContext>,
): WrappedTextSlot[] {
  const { input, timeline } = context;
  const insertionY = timeline[0].insertionY;
  const queueSpecs: MovingCardSpec[] = input.queue.map((item, index) => {
    return {
      slotId: `queue.${index}.label`,
      fieldPath: ["queue", index, "label"],
      text: item.label,
      baseCardX: 100,
      baseCardY: 190 + 58 * index,
      queueIndex: index,
      isVisible: (pose) => {
        return pose.queueVisible[index];
      },
      getPoseOrigin: (pose) => {
        return { cardX: 100, cardY: pose.queueYs[index] };
      },
    };
  });
  const incomingSpec: MovingCardSpec = {
    slotId: "incomingItem.label",
    fieldPath: ["incomingItem", "label"],
    text: input.incomingItem.label,
    baseCardX: 100,
    baseCardY: insertionY,
    isVisible: (pose) => {
      return pose.incomingVisible;
    },
    getPoseOrigin: (pose) => {
      return { cardX: pose.incomingX, cardY: pose.incomingY };
    },
  };
  return [...queueSpecs, incomingSpec].map((spec) => {
    return _buildMovingCardSlot(context, spec);
  });
}
