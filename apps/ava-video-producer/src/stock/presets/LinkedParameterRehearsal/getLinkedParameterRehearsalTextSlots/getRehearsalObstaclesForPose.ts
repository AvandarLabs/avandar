import { normalizeFiniteRange } from "../../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { evaluateAffineRule } from "../evaluateAffineRule";
import {
  REHEARSAL_UNIT_HALF_STROKE,
  type RehearsalFramePose,
  type RehearsalThemeMetrics,
} from "../LinkedParameterRehearsalTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../LinkedParameterRehearsal.schema";

type CouplingBoxesOptions = {
  sourceX: number;
  pointerX: number;
  outputIndex: number;
  laneY: number;
};

function _getRulerTrackBoxes(
  laneY: number,
  rulerHalf: number,
): StockObstacleBox[] {
  return [
    { xMin: 380, xMax: 650, yMin: laneY - rulerHalf, yMax: laneY + rulerHalf },
    {
      xMin: 380 - rulerHalf,
      xMax: 380 + rulerHalf,
      yMin: laneY - 7,
      yMax: laneY + 7,
    },
    {
      xMin: 650 - rulerHalf,
      xMax: 650 + rulerHalf,
      yMin: laneY - 7,
      yMax: laneY + 7,
    },
  ];
}

function _getCouplingBoxes(
  options: Readonly<CouplingBoxesOptions>,
): StockObstacleBox[] {
  const { sourceX, pointerX, outputIndex, laneY } = options;
  const half = REHEARSAL_UNIT_HALF_STROKE;
  const elbowY = 192 + outputIndex * 5;
  const channelX = 348 + outputIndex * 6;
  return [
    {
      xMin: sourceX - half,
      xMax: sourceX + half,
      yMin: 170,
      yMax: elbowY + half,
    },
    {
      xMin: Math.min(sourceX, channelX) - half,
      xMax: Math.max(sourceX, channelX) + half,
      yMin: elbowY - half,
      yMax: elbowY + half,
    },
    {
      xMin: channelX - half,
      xMax: channelX + half,
      yMin: elbowY - half,
      yMax: laneY + half,
    },
    {
      xMin: channelX - half,
      xMax: pointerX,
      yMin: laneY - half,
      yMax: laneY + half,
    },
  ];
}

function _getSourceBoxes(
  input: Readonly<Input>,
  pose: Readonly<RehearsalFramePose>,
  rulerHalf: number,
): StockObstacleBox[] {
  if (!pose.introVisible) {
    return [];
  }
  const baselineX =
    380 +
    270 *
      normalizeFiniteRange({
        value: input.source.baseline,
        min: input.source.min,
        max: input.source.max,
      });
  const markerRadius = 10 + REHEARSAL_UNIT_HALF_STROKE;
  return [
    ..._getRulerTrackBoxes(170, rulerHalf),
    ...(input.showBaselineMarkers
      ? [
          {
            xMin: baselineX - markerRadius,
            xMax: baselineX + markerRadius,
            yMin: 170 - markerRadius,
            yMax: 170 + markerRadius,
          },
        ]
      : []),
    {
      xMin: pose.sourceX - 6,
      xMax: pose.sourceX + 6,
      yMin: 164,
      yMax: 176,
    },
  ];
}

function _getOutputBaselineMarkerBox(
  input: Readonly<Input>,
  output: Readonly<Input["outputs"][number]>,
  laneY: number,
): StockObstacleBox[] {
  if (!input.showBaselineMarkers) {
    return [];
  }
  const markerRadius = 9 + REHEARSAL_UNIT_HALF_STROKE;
  const baselineValue = evaluateAffineRule({
    source: input.source.baseline,
    multiplier: output.multiplier,
    offset: output.offset,
  });
  const baselineX =
    380 +
    270 *
      normalizeFiniteRange({
        value: baselineValue,
        min: output.min,
        max: output.max,
      });
  return [
    {
      xMin: baselineX - markerRadius,
      xMax: baselineX + markerRadius,
      yMin: laneY - markerRadius,
      yMax: laneY + markerRadius,
    },
  ];
}

function _getOutputBoxes(
  input: Readonly<Input>,
  pose: Readonly<RehearsalFramePose>,
  rulerHalf: number,
): StockObstacleBox[] {
  return input.outputs.flatMap((output, index) => {
    if (!pose.outputVisible[index]) {
      return [];
    }
    const laneY = 252 + index * 90;
    const pointerX = pose.outputPointerX[index];
    return [
      ..._getRulerTrackBoxes(laneY, rulerHalf),
      ...(output.multiplier !== 0
        ? _getCouplingBoxes({
            sourceX: pose.sourceX,
            pointerX,
            outputIndex: index,
            laneY,
          })
        : []),
      ..._getOutputBaselineMarkerBox(input, output, laneY),
      {
        xMin: pointerX - 5,
        xMax: pointerX + 5,
        yMin: laneY - 5,
        yMax: laneY + 5,
      },
    ];
  });
}

/** Collects every visible ruler, coupling, baseline, and pointer obstacle. */
export function getRehearsalObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<RehearsalFramePose>,
  metrics: Readonly<RehearsalThemeMetrics>,
): StockObstacleBox[] {
  return [
    ..._getSourceBoxes(input, pose, metrics.rulerHalf),
    ..._getOutputBoxes(input, pose, metrics.rulerHalf),
  ];
}
