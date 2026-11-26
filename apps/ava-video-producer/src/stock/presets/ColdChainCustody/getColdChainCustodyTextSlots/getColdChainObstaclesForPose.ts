import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ColdChainCustody.schema";
import type { ColdChainFramePose } from "../ColdChainCustodyTextGeometry";

/** Obstacle box tagged with its geometry source for attribution. */
export type ColdChainObstacle = StockObstacleBox &
  Readonly<{ kind: "box" | "shape" | "motion" | "solid" }>;

type PoseObstacleOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  pose: Readonly<ColdChainFramePose>;
};

const DEFAULT_STROKE_HALF = 0.5;
const DIAMOND_HALF_SPAN = 6 + DEFAULT_STROKE_HALF * Math.SQRT2;
const REVIEW_APEX_OFFSET = 6 + (DEFAULT_STROKE_HALF * Math.hypot(6, 11)) / 6;
const REVIEW_BASE_HALF_X =
  6 + DEFAULT_STROKE_HALF / Math.tan(Math.atan2(11, 6) / 2);
const BROKEN_MITER_SIN_HALF =
  Math.hypot(
    -Math.SQRT1_2 + 2 / Math.sqrt(5),
    -Math.SQRT1_2 - 1 / Math.sqrt(5),
  ) / 2;
const BROKEN_HALF_X = 4 + DEFAULT_STROKE_HALF / BROKEN_MITER_SIN_HALF;

function _getObjectGlyphBox(
  kind: "building" | "device" | "resource" | "box",
  x: number,
  y: number,
  size: number,
  defaultStroke: number,
  obstacleKind: "solid" | "motion",
): ColdChainObstacle {
  const scale = size / 48;
  const strokeHalf = (defaultStroke / 2) * scale;
  const extents =
    kind === "building"
      ? { left: 23, right: 23, top: 22, bottom: 21 }
      : kind === "device"
        ? { left: 22, right: 22, top: 17, bottom: 22 }
        : kind === "resource"
          ? { left: 18, right: 18, top: 21, bottom: 18 }
          : { left: 21, right: 21, top: 20, bottom: 23 };
  return {
    kind: obstacleKind,
    xMin: x - extents.left * scale - strokeHalf,
    xMax: x + extents.right * scale + strokeHalf,
    yMin: y - extents.top * scale - strokeHalf,
    yMax: y + extents.bottom * scale + strokeHalf,
  };
}

function _getMonitoringMarkBox(
  value: string | boolean,
  x: number,
  y: number,
): ColdChainObstacle {
  if (value === "review") {
    return {
      kind: "shape",
      xMin: x - REVIEW_BASE_HALF_X,
      xMax: x + REVIEW_BASE_HALF_X,
      yMin: y - REVIEW_APEX_OFFSET,
      yMax: y + 5 + DEFAULT_STROKE_HALF,
    };
  }
  return value === "logged"
    ? {
        kind: "shape",
        xMin: x - 5 - DEFAULT_STROKE_HALF,
        xMax: x + 5 + DEFAULT_STROKE_HALF,
        yMin: y - 5 - DEFAULT_STROKE_HALF,
        yMax: y + 5 + DEFAULT_STROKE_HALF,
      }
    : {
        kind: "shape",
        xMin: x - 5,
        xMax: x + 5,
        yMin: y - DEFAULT_STROKE_HALF,
        yMax: y + DEFAULT_STROKE_HALF,
      };
}

function _getFactMarkBox(
  kind: "monitoring" | "acknowledgement" | "seal",
  value: string | boolean,
  x: number,
  y: number,
): ColdChainObstacle {
  if (kind === "acknowledgement") {
    return {
      kind: "box",
      xMin: x - 4 - DEFAULT_STROKE_HALF,
      xMax: x + 5 + DEFAULT_STROKE_HALF,
      yMin: y - 5 - DEFAULT_STROKE_HALF,
      yMax: y + 5 + DEFAULT_STROKE_HALF,
    };
  }
  if (kind === "monitoring") {
    return _getMonitoringMarkBox(value, x, y);
  }
  return value === "broken"
    ? {
        kind: "shape",
        xMin: x - BROKEN_HALF_X,
        xMax: x + BROKEN_HALF_X,
        yMin: y - 5 - DEFAULT_STROKE_HALF,
        yMax: y + 5 + DEFAULT_STROKE_HALF,
      }
    : {
        kind: "shape",
        xMin: x - DIAMOND_HALF_SPAN,
        xMax: x + DIAMOND_HALF_SPAN,
        yMin: y - DIAMOND_HALF_SPAN,
        yMax: y + DIAMOND_HALF_SPAN,
      };
}

function _getCheckpointObstacles(
  input: Readonly<Input>,
  pose: Readonly<ColdChainFramePose>,
): ColdChainObstacle[] {
  return input.crates.flatMap((crate, crateIndex) => {
    const laneY = 165 + crateIndex * 50;
    return crate.checkpoints.flatMap((checkpoint, stopIndex) => {
      if (!pose.checkpointVisible[crateIndex][stopIndex]) {
        return [];
      }
      const centerX = 280 + stopIndex * 230;
      const centerY = laneY + 25;
      return [
        ...(input.showMonitoring
          ? [
              _getFactMarkBox(
                "monitoring",
                checkpoint.state,
                centerX - 20,
                centerY,
              ),
            ]
          : []),
        _getFactMarkBox(
          "acknowledgement",
          checkpoint.acknowledged,
          centerX,
          centerY,
        ),
        _getFactMarkBox("seal", checkpoint.seal, centerX + 21, centerY),
      ];
    });
  });
}

function _getLegendMarkObstacles(input: Readonly<Input>): ColdChainObstacle[] {
  const monitoring: ColdChainObstacle[] = input.showMonitoring
    ? (["logged", "review", "missing"] as const).map((value, row) => {
        return _getFactMarkBox("monitoring", value, 32, 412 + row * 48);
      })
    : [];
  const acknowledgements: ColdChainObstacle[] = [true, false].map(
    (value, row) => {
      return _getFactMarkBox("acknowledgement", value, 337, 412 + row * 48);
    },
  );
  const seals: ColdChainObstacle[] = (
    ["intact", "broken", "unknown"] as const
  ).map((value, row) => {
    return _getFactMarkBox("seal", value, 642, 412 + row * 48);
  });
  return [...monitoring, ...acknowledgements, ...seals];
}

function _getLaneAndStopObstacles(
  input: Readonly<Input>,
  pose: Readonly<ColdChainFramePose>,
  defaultStroke: number,
): ColdChainObstacle[] {
  const stopGlyphs = input.stops.map((stop, index) => {
    const kind =
      stop.kind === "vehicle" || stop.kind === "courier"
        ? "device"
        : "building";
    return _getObjectGlyphBox(
      kind,
      180 + index * 230,
      110,
      32,
      defaultStroke,
      "solid",
    );
  });
  const tracks: ColdChainObstacle[] = input.crates.map((_crate, index) => {
    const laneY = 165 + index * 50;
    return {
      kind: "shape",
      xMin: 280,
      xMax: 740,
      yMin: laneY - DEFAULT_STROKE_HALF,
      yMax: laneY + DEFAULT_STROKE_HALF,
    };
  });
  const containers = input.crates.map((crate, index) => {
    const kind = crate.kind === "carrier" ? "resource" : "box";
    return _getObjectGlyphBox(
      kind,
      pose.containerXs[index],
      165 + index * 50,
      26,
      defaultStroke,
      "motion",
    );
  });
  return [...stopGlyphs, ...tracks, ...containers];
}

/**
 * Returns every categorized stroked non-text obstacle box in
 * `cold-chain-custody` at one sampled loop pose.
 */
export function getColdChainObstaclesForPose({
  input,
  theme,
  pose,
}: Readonly<PoseObstacleOptions>): ColdChainObstacle[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const defaultStroke = scales.stroke(theme.semantic.stroke.default);
  const globe: ColdChainObstacle[] =
    input.geographyMode === "globe-and-schematic"
      ? [{ kind: "shape", xMin: 869.5, xMax: 930.5, yMin: 19.5, yMax: 80.5 }]
      : [];
  return [
    ...globe,
    ..._getLaneAndStopObstacles(input, pose, defaultStroke),
    ..._getCheckpointObstacles(input, pose),
    ..._getLegendMarkObstacles(input),
  ];
}
