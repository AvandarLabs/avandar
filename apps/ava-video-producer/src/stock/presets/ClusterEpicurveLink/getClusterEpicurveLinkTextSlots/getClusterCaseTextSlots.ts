import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  CLUSTER_EPICURVE_LINK_ITEM,
  createClusterNeighbor,
  getClusterSlotDiagnostic,
  type ClusterFramePose,
} from "../ClusterEpicurveLinkTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getCasePositionsFromInput } from "../getCasePositionsFromInput";

type CaseSlotOptions = Readonly<{
  theme: ResolvedVideoTheme;
  positions: ReturnType<typeof getCasePositionsFromInput>;
  timeline: readonly ClusterFramePose[];
  obstacles: readonly StockObstacleBox[];
}>;

const DEFAULT_STROKE_HALF = 0.5;
const LIFTED_RADIUS = 9;
const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _buildKeySlot(
  theme: ResolvedVideoTheme,
  index: number,
  keyRadius: number,
): SingleLineTextSlot {
  const top = 143 + index * 26;
  const baseSlot = getStockRawSlot(theme, {
    item: CLUSTER_EPICURVE_LINK_ITEM,
    slotId: `cases.${index}.key`,
    fieldPath: ["cases", index],
    text: String(index + 1),
    x: 638.5,
    y: 160 + index * 26,
    width: 23,
    anchor: "middle",
    nativeAttributes: true,
  });
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 23,
    height: 23,
    radius: keyRadius,
    stroke: DEFAULT_STROKE_HALF,
    top,
  });
  const innerBounds: StockTextRectangle = {
    x: 627 + DEFAULT_STROKE_HALF + inset,
    y: top + DEFAULT_STROKE_HALF,
    width: Math.max(0.01, 23 - (DEFAULT_STROKE_HALF + inset) * 2),
    height: 23 - DEFAULT_STROKE_HALF * 2,
  };
  return {
    ...baseSlot,
    availableBounds: getIntersectedStockBounds(innerBounds, STOCK_TEXT_CANVAS),
    ...getClusterSlotDiagnostic({
      theme,
      boxNeighbor: createClusterNeighbor(`cases.${index}.keyBox`, "sketch.box"),
    }),
  };
}

function _buildCaseLabelSlot(
  theme: ResolvedVideoTheme,
  position: ReturnType<typeof getCasePositionsFromInput>[number],
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    CLUSTER_EPICURVE_LINK_ITEM,
    ["cases", position.index, "label"],
    position.record.label,
    660,
    158 + position.index * 26,
    282,
    12,
    1,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getClusterSlotDiagnostic({
      theme,
      boxNeighbor: createClusterNeighbor(
        `cases.${position.index}.keyBox`,
        "sketch.box",
      ),
    }),
  };
}

function _buildSegmentSlot(
  theme: ResolvedVideoTheme,
  position: ReturnType<typeof getCasePositionsFromInput>[number],
): SingleLineTextSlot {
  const rectBounds: StockTextRectangle = {
    x: position.histogramX - 15,
    y: position.histogramY - 13,
    width: 30,
    height: 15,
  };
  return getStockRawSlot(theme, {
    item: CLUSTER_EPICURVE_LINK_ITEM,
    slotId: `cases.${position.index}.segment`,
    fieldPath: ["cases", position.index],
    text: String(position.index + 1),
    x: position.histogramX,
    y: position.histogramY - 1,
    width: 30,
    anchor: "middle",
    nativeAttributes: true,
    availableBounds: getIntersectedStockBounds(rectBounds, STOCK_TEXT_CANVAS),
  });
}

function _getLiftedInnerBounds(
  baseSlot: SingleLineTextSlot,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: LIFTED_RADIUS * 2,
    height: LIFTED_RADIUS * 2,
    radius: LIFTED_RADIUS,
    stroke: DEFAULT_STROKE_HALF,
    top: -LIFTED_RADIUS,
  });
  const roundedBounds: StockTextRectangle = {
    x: -LIFTED_RADIUS + DEFAULT_STROKE_HALF + inset,
    y: -LIFTED_RADIUS + DEFAULT_STROKE_HALF,
    width: Math.max(
      0.01,
      LIFTED_RADIUS * 2 - (DEFAULT_STROKE_HALF + inset) * 2,
    ),
    height: (LIFTED_RADIUS - DEFAULT_STROKE_HALF) * 2,
  };
  const paint = getStockTextPaint(baseSlot);
  const innerRadius = LIFTED_RADIUS - DEFAULT_STROKE_HALF;
  const maxAbsY = paint
    ? Math.max(Math.abs(paint.yMin), Math.abs(paint.yMax))
    : 0;
  const chordHalf =
    maxAbsY < innerRadius
      ? Math.sqrt(innerRadius * innerRadius - maxAbsY * maxAbsY)
      : 0;
  const chordBounds: StockTextRectangle = {
    x: -chordHalf,
    y: -innerRadius,
    width: Math.max(0.01, chordHalf * 2),
    height: innerRadius * 2,
  };
  return getIntersectedStockBounds(roundedBounds, chordBounds);
}

function _buildLiftedSlot(
  theme: ResolvedVideoTheme,
  index: number,
  timeline: readonly ClusterFramePose[],
): SingleLineTextSlot {
  const baseSlot = getStockRawSlot(theme, {
    item: CLUSTER_EPICURVE_LINK_ITEM,
    slotId: `cases.${index}.lifted`,
    fieldPath: ["cases", index],
    text: String(index + 1),
    x: 0,
    y: 4,
    width: LIFTED_RADIUS * 2,
    anchor: "middle",
    nativeAttributes: true,
  });
  const innerBounds = _getLiftedInnerBounds(baseSlot);
  const availableBounds = timeline.reduce<StockTextRectangle>(
    (current, pose) => {
      const lifted = pose.liftedByIndex.find((candidate) => {
        return candidate.index === index;
      });
      if (!lifted) {
        return current;
      }
      return getIntersectedStockBounds(current, {
        x: STOCK_TEXT_CANVAS.x - lifted.x,
        y: STOCK_TEXT_CANVAS.y - lifted.y,
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      });
    },
    innerBounds,
  );
  return {
    ...baseSlot,
    availableBounds,
    ...getClusterSlotDiagnostic({
      theme,
      shapeNeighbor: createClusterNeighbor(
        `cases.${index}.liftedCircle`,
        "sketch.shape",
      ),
      motionKinds: ["travel", "reveal"],
      motionNeighbor: createClusterNeighbor(
        `cases.${index}.liftedArc`,
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares key, label, histogram segment, and lifted slots for every case. */
export function getClusterCaseTextSlots({
  theme,
  positions,
  timeline,
  obstacles,
}: CaseSlotOptions): TextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const keyRadius = scales.corner(6);
  return positions.flatMap((position) => {
    return [
      _buildKeySlot(theme, position.index, keyRadius),
      _buildCaseLabelSlot(theme, position, obstacles),
      _buildSegmentSlot(theme, position),
      ...(position.isInvestigated
        ? [_buildLiftedSlot(theme, position.index, timeline)]
        : []),
    ];
  });
}
