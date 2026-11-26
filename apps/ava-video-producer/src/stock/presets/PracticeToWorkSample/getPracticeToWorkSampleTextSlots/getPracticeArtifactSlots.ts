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
  PRACTICE_ITEM,
  PRACTICE_UNIT_HALF_STROKE,
  createPracticeNeighbor,
  getPracticeSlotDiagnostic,
  type PracticeFramePose,
  type PracticeThemeMetrics,
} from "../PracticeToWorkSampleTextGeometry";
import { getPracticeArtifactInnerObstacles } from "./getPracticeObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PracticeToWorkSample.schema";

/** Shared theme, timeline, and metric state for practice slot builders. */
export type PracticeBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly PracticeFramePose[];
  metrics: PracticeThemeMetrics;
};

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

function _getArtifactInitialBounds(
  baseSlot: WrappedTextSlot,
  restX: number,
  restY: number,
  material: "sheet" | Input["workpieces"]["material"],
  metrics: Readonly<PracticeThemeMetrics>,
): StockTextRectangle {
  const radius =
    material === "fabric" ? metrics.fabricCorner : metrics.sheetCorner;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 220,
    height: 116,
    radius,
    stroke: metrics.defaultHalf,
    top: restY,
  });
  const cardBounds: StockTextRectangle = {
    x: restX + metrics.defaultHalf + inset,
    y: restY + metrics.defaultHalf,
    width: 220 - 2 * (metrics.defaultHalf + inset),
    height: 116 - 2 * metrics.defaultHalf,
  };
  if (material !== "fabric") {
    return cardBounds;
  }
  const seamBounds: StockTextRectangle = {
    x: restX + 7 + PRACTICE_UNIT_HALF_STROKE,
    y: restY + 7 + PRACTICE_UNIT_HALF_STROKE,
    width: 206 - 2 * PRACTICE_UNIT_HALF_STROKE,
    height: 102 - 2 * PRACTICE_UNIT_HALF_STROKE,
  };
  return getIntersectedStockBounds(cardBounds, seamBounds);
}

function _getLocalBandSpan(
  baseSlot: WrappedTextSlot,
  restX: number,
): { xMin: number; xMax: number } {
  const bands = getStockSlotLineBounds(baseSlot);
  if (bands.length === 0) {
    return { xMin: 30, xMax: 210 };
  }
  return {
    xMin: Math.min(
      ...bands.map((band) => {
        return band.xMin - restX;
      }),
    ),
    xMax: Math.max(
      ...bands.map((band) => {
        return band.xMax - restX;
      }),
    ),
  };
}

type ArtifactPoseBoundsOptions = {
  context: Readonly<PracticeBuildContext>;
  pose: Readonly<PracticeFramePose>;
  bands: ReturnType<typeof getStockSlotLineBounds>;
  localSpan: Readonly<{ xMin: number; xMax: number }>;
  edges: Readonly<{ left: number; top: number; right: number; bottom: number }>;
  restX: number;
  isPractice: boolean;
};

function _getArtifactPoseBounds({
  context,
  pose,
  bands,
  localSpan,
  edges,
  restX,
  isPractice,
}: Readonly<ArtifactPoseBoundsOptions>): StockTextRectangle {
  const deltaX = isPractice ? pose.practiceX - restX : 0;
  const deltaY = isPractice ? pose.practiceY - 270 : 0;
  const canvasRect: StockTextRectangle = {
    x: STOCK_TEXT_CANVAS.x - deltaX,
    y: STOCK_TEXT_CANVAS.y - deltaY,
    width: STOCK_TEXT_CANVAS.width,
    height: STOCK_TEXT_CANVAS.height,
  };
  const shifted = getPracticeArtifactInnerObstacles(
    context.input,
    pose,
    context.metrics,
    isPractice,
    localSpan,
  ).map((box) => {
    return _shiftBox(box, deltaX, deltaY);
  });
  const cleared = getBoundsClearedOfObstacles({
    bands,
    initial: edges,
    obstacles: shifted,
  });
  return getIntersectedStockBounds(cleared, canvasRect);
}

type ArtifactPoseIntersectionOptions = {
  context: Readonly<PracticeBuildContext>;
  activePoses: readonly PracticeFramePose[];
  baseSlot: WrappedTextSlot;
  innerBase: Readonly<StockTextRectangle>;
  isPractice: boolean;
};

function _intersectArtifactPoses({
  context,
  activePoses,
  baseSlot,
  innerBase,
  isPractice,
}: Readonly<ArtifactPoseIntersectionOptions>): StockTextRectangle {
  const restX = isPractice ? 370 : 590;
  const bands = getStockSlotLineBounds(baseSlot);
  const localSpan = _getLocalBandSpan(baseSlot, restX);
  const edges = {
    left: innerBase.x,
    top: innerBase.y,
    right: innerBase.x + innerBase.width,
    bottom: innerBase.y + innerBase.height,
  };
  return activePoses.reduce<StockTextRectangle>((current, pose) => {
    const poseBounds = _getArtifactPoseBounds({
      context,
      pose,
      bands,
      localSpan,
      edges,
      restX,
      isPractice,
    });
    return getIntersectedStockBounds(current, poseBounds);
  }, innerBase);
}

function _createArtifactBaseSlot(
  context: Readonly<PracticeBuildContext>,
  restX: number,
  isPractice: boolean,
): WrappedTextSlot {
  const { input, theme } = context;
  return {
    ...getStockLabelSlot(
      theme,
      PRACTICE_ITEM,
      ["task"],
      `${input.task.value} ${input.task.unit}`,
      restX + 30,
      365,
      180,
      14,
      1,
    ),
    slotId: isPractice ? "measurements.practice" : "measurements.application",
  };
}

function _buildArtifactSlot(
  context: Readonly<PracticeBuildContext>,
  isPractice: boolean,
): WrappedTextSlot | undefined {
  const activePoses = context.timeline.filter((pose) => {
    return isPractice
      ? pose.practiceMounted && pose.practiceProgress > 0
      : pose.transfer > 0 && pose.applicationProgress > 0;
  });
  if (activePoses.length === 0) {
    return undefined;
  }
  const restX = isPractice ? 370 : 590;
  const baseSlot = _createArtifactBaseSlot(context, restX, isPractice);
  const material = isPractice ? "sheet" : context.input.workpieces.material;
  const innerBase = _getArtifactInitialBounds(
    baseSlot,
    restX,
    270,
    material,
    context.metrics,
  );
  return {
    ...baseSlot,
    availableBounds: _intersectArtifactPoses({
      context,
      activePoses,
      baseSlot,
      innerBase,
      isPractice,
    }),
    ...getPracticeSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: createPracticeNeighbor("artifact.card", "sketch.box"),
      shapeNeighbor: createPracticeNeighbor("artifact.mark", "sketch.shape"),
      motionNeighbor: createPracticeNeighbor(
        "artifact.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares mounted measurement slots for practice and application samples. */
export function getPracticeArtifactSlots(
  context: Readonly<PracticeBuildContext>,
): WrappedTextSlot[] {
  const practiceSlot = _buildArtifactSlot(context, true);
  const applicationSlot = _buildArtifactSlot(context, false);
  return [
    ...(practiceSlot ? [practiceSlot] : []),
    ...(applicationSlot ? [applicationSlot] : []),
  ];
}
