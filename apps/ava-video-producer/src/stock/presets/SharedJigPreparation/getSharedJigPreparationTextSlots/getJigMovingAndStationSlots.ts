import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_JIG_ITEM,
  createJigNeighbor,
  getJigSlotDiagnostic,
  type JigFramePose,
  type JigThemeMetrics,
} from "../SharedJigPreparationTextGeometry";
import { getJigObstaclesForPose } from "./getJigObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SharedJigPreparation.schema";

/** Shared theme, timeline, and geometry metrics for jig preparation slots. */
export type JigBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly JigFramePose[];
  metrics: Readonly<JigThemeMetrics>;
};

type MovingSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  baseX: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  getLiveX: (pose: Readonly<JigFramePose>) => number;
};

function _getMovingBounds(
  context: Readonly<JigBuildContext>,
  baseSlot: WrappedTextSlot,
  spec: Readonly<MovingSlotSpec>,
): StockTextRectangle {
  const { input, timeline, metrics } = context;
  const canvasBounds = timeline.reduce<StockTextRectangle>((current, pose) => {
    const deltaX = spec.getLiveX(pose) - spec.baseX;
    return getIntersectedStockBounds(current, {
      x: -deltaX,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, STOCK_TEXT_CANVAS);
  const shiftedObstacles = timeline.flatMap((pose) => {
    const deltaX = spec.getLiveX(pose) - spec.baseX;
    return getJigObstaclesForPose(input, pose, metrics).map((box) => {
      return {
        xMin: box.xMin - deltaX,
        xMax: box.xMax - deltaX,
        yMin: box.yMin,
        yMax: box.yMax,
      };
    });
  });
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: {
      left: canvasBounds.x,
      top: canvasBounds.y,
      right: canvasBounds.x + canvasBounds.width,
      bottom: canvasBounds.y + canvasBounds.height,
    },
    obstacles: shiftedObstacles,
  });
}

function _buildMovingSlot(
  context: Readonly<JigBuildContext>,
  spec: Readonly<MovingSlotSpec>,
): WrappedTextSlot {
  const { theme } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    SHARED_JIG_ITEM,
    spec.fieldPath,
    spec.text,
    spec.baseX,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  return {
    ...baseSlot,
    availableBounds: _getMovingBounds(context, baseSlot, spec),
    ...getJigSlotDiagnostic({
      theme,
      boxNeighbor: createJigNeighbor("station.workpiece", "sketch.box"),
      shapeNeighbor: createJigNeighbor("guide.body", "sketch.shape"),
      motionNeighbor: createJigNeighbor("guide.travel", "motion.travel.easing"),
    }),
  };
}

function _buildStationSlot(
  context: Readonly<JigBuildContext>,
  baseSlot: WrappedTextSlot,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.flatMap((pose) => {
    return getJigObstaclesForPose(input, pose, metrics);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getJigSlotDiagnostic({
      theme,
      boxNeighbor: createJigNeighbor("station.workpiece", "sketch.box"),
      shapeNeighbor: createJigNeighbor("guide.body", "sketch.shape"),
      motionNeighbor: createJigNeighbor("guide.travel", "motion.travel.easing"),
    }),
  };
}

function _getAllStationSlots(
  context: Readonly<JigBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline } = context;
  const centers = timeline[0].centers;
  return input.collaborators.flatMap((collaborator, index) => {
    const centerX = centers[index];
    return [
      _buildStationSlot(
        context,
        getStockLabelSlot(
          theme,
          SHARED_JIG_ITEM,
          ["collaborators", index, "label"],
          collaborator.label,
          centerX - 88,
          200,
          176,
          18,
          3,
        ),
      ),
      _buildStationSlot(
        context,
        getStockLabelSlot(
          theme,
          SHARED_JIG_ITEM,
          ["collaborators", index, "workpieceLabel"],
          collaborator.workpieceLabel,
          centerX - 100,
          480,
          200,
          14,
          3,
        ),
      ),
    ];
  });
}

/** Declares collaborator station, moving maker, and moving guide slots. */
export function getJigMovingAndStationSlots(
  context: Readonly<JigBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  return [
    ..._getAllStationSlots(context),
    _buildMovingSlot(context, {
      fieldPath: ["makerLabel"],
      text: input.makerLabel,
      baseX: 40,
      y: 550,
      width: 300,
      fontSize: 12,
      maxLines: 2,
      getLiveX: (pose) => {
        return Math.min(610, pose.guideX - 40);
      },
    }),
    _buildMovingSlot(context, {
      fieldPath: ["guide", "label"],
      text: input.guide.label,
      baseX: 80,
      y: 132,
      width: 220,
      fontSize: 14,
      maxLines: 3,
      getLiveX: (pose) => {
        return Math.min(690, pose.guideX);
      },
    }),
  ];
}
