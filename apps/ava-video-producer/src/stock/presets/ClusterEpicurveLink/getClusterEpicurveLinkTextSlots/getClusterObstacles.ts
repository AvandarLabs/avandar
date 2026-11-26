import { prop } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { ClusterFramePose } from "../ClusterEpicurveLinkTextGeometry";
import type { getCasePositionsFromInput } from "../getCasePositionsFromInput";

/** Static obstacle box tagged with its geometry source for attribution. */
export type ClusterObstacle = StockObstacleBox &
  Readonly<{ kind: "box" | "shape" | "solid" }>;

type ClusterObstacleOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  positions: ReturnType<typeof getCasePositionsFromInput>;
};

type ClusterGuideOptions = {
  input: Readonly<Input>;
  positions: ReturnType<typeof getCasePositionsFromInput>;
};

type ClusterLiftedPoseOptions = {
  pose: Readonly<ClusterFramePose>;
  liftedPaints: ReadonlyMap<number, StockObstacleBox>;
};

const DEFAULT_STROKE_HALF = 0.5;
const LIFTED_OUTER_RADIUS = 9 + DEFAULT_STROKE_HALF;
const MAP_PANEL: ClusterObstacle = {
  kind: "solid",
  xMin: 45,
  xMax: 325,
  yMin: 130,
  yMax: 350,
};

function _getBracketObstacle(
  positions: ReturnType<typeof getCasePositionsFromInput>,
  bracketHalf: number,
): ClusterObstacle {
  const selected = positions.filter(prop("isInvestigated"));
  return {
    kind: "shape",
    xMin: Math.min(...selected.map(prop("mapX"))) - 10 - bracketHalf,
    xMax: Math.max(...selected.map(prop("mapX"))) + 10 + bracketHalf,
    yMin: Math.min(...selected.map(prop("mapY"))) - 12 - bracketHalf,
    yMax: Math.max(...selected.map(prop("mapY"))) + 12 + bracketHalf,
  };
}

function _getHistogramAndKeyObstacles(
  binCount: number,
  positions: ReturnType<typeof getCasePositionsFromInput>,
): ClusterObstacle[] {
  const binLines: ClusterObstacle[] = Array.from(
    { length: binCount + 1 },
    (_unused, index) => {
      return {
        kind: "shape",
        xMin: 348 + index * 38,
        xMax: 382 + index * 38,
        yMin: 343 - DEFAULT_STROKE_HALF,
        yMax: 343 + DEFAULT_STROKE_HALF,
      };
    },
  );
  const bars: ClusterObstacle[] = positions.map((position) => {
    return {
      kind: "solid",
      xMin: position.histogramX - 15,
      xMax: position.histogramX + 15,
      yMin: position.histogramY - 13,
      yMax: position.histogramY + 2,
    };
  });
  const keyBoxes: ClusterObstacle[] = positions.map((position) => {
    const pad = position.isFocused
      ? 1 + DEFAULT_STROKE_HALF
      : DEFAULT_STROKE_HALF;
    return {
      kind: "box",
      xMin: 627 - pad,
      xMax: 650 + pad,
      yMin: 143 + position.index * 26 - pad,
      yMax: 166 + position.index * 26 + pad,
    };
  });
  return [...binLines, ...bars, ...keyBoxes];
}

function _getButtSegmentBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  halfStroke: number,
): StockObstacleBox {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const offsetX =
    length > 1e-9 ? (Math.abs(y2 - y1) / length) * halfStroke : halfStroke;
  const offsetY =
    length > 1e-9 ? (Math.abs(x2 - x1) / length) * halfStroke : halfStroke;
  return {
    xMin: Math.min(x1, x2) - offsetX,
    xMax: Math.max(x1, x2) + offsetX,
    yMin: Math.min(y1, y2) - offsetY,
    yMax: Math.max(y1, y2) + offsetY,
  };
}

/**
 * Returns every categorized static non-text obstacle box in
 * `cluster-epicurve-link`, including map panel, investigation bracket,
 * histogram bars, bin lines, and case key boxes.
 */
export function getClusterObstacles({
  input,
  theme,
  positions,
}: Readonly<ClusterObstacleOptions>): ClusterObstacle[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const bracketHalf = scales.stroke(theme.semantic.stroke.default) / 2;
  return [
    MAP_PANEL,
    _getBracketObstacle(positions, bracketHalf),
    ..._getHistogramAndKeyObstacles(input.timeBins.length, positions),
  ];
}

/**
 * Returns dashed identity-guide line boxes for investigated cases when
 * `showIdentityGuides` is enabled.
 */
export function getClusterGuideObstacles({
  input,
  positions,
}: Readonly<ClusterGuideOptions>): StockObstacleBox[] {
  if (!input.showIdentityGuides) {
    return [];
  }
  return positions.filter(prop("isInvestigated")).map((position) => {
    return _getButtSegmentBox(
      position.mapX,
      position.mapY,
      position.histogramX,
      position.histogramY - 6,
      DEFAULT_STROKE_HALF,
    );
  });
}

/**
 * Returns animated lifted-case circle and numeral paint boxes for one sampled
 * frame whenever `pose.visibility > 0`.
 */
export function getClusterLiftedPoseObstacles({
  pose,
  liftedPaints,
}: Readonly<ClusterLiftedPoseOptions>): StockObstacleBox[] {
  if (pose.visibility <= 0) {
    return [];
  }
  return pose.liftedByIndex.flatMap((lifted) => {
    const circleBox: StockObstacleBox = {
      xMin: lifted.x - LIFTED_OUTER_RADIUS,
      xMax: lifted.x + LIFTED_OUTER_RADIUS,
      yMin: lifted.y - LIFTED_OUTER_RADIUS,
      yMax: lifted.y + LIFTED_OUTER_RADIUS,
    };
    const paint = liftedPaints.get(lifted.index);
    if (!paint) {
      return [circleBox];
    }
    return [
      circleBox,
      {
        xMin: paint.xMin + lifted.x,
        xMax: paint.xMax + lifted.x,
        yMin: paint.yMin + lifted.y,
        yMax: paint.yMax + lifted.y,
      },
    ];
  });
}
