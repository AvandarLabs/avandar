import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SpecimenAliquotBalance.schema";
import type {
  SpecimenFramePose,
  SpecimenThemeMetrics,
} from "../SpecimenAliquotBalanceTextGeometry";

function _getTubeBoxes(
  centerX: number,
  volume: number,
  metrics: Readonly<SpecimenThemeMetrics>,
): StockObstacleBox[] {
  const { tubeHalf, rimHalf } = metrics;
  const outline: StockObstacleBox = {
    xMin: centerX - 25 - tubeHalf,
    xMax: centerX + 25 + tubeHalf,
    yMin: 148 - tubeHalf,
    yMax: 278 + tubeHalf,
  };
  const rim: StockObstacleBox = {
    xMin: centerX - 29,
    xMax: centerX + 29,
    yMin: 146 - rimHalf,
    yMax: 146 + rimHalf,
  };
  const liquid: StockObstacleBox[] =
    volume > 0
      ? [
          {
            xMin: centerX - 20,
            xMax: centerX + 20,
            yMin: 270 - volume * 9,
            yMax: 270,
          },
        ]
      : [];
  return [outline, rim, ...liquid];
}

function _getLineageBoxes(
  childCenterX: number,
  lineageHalf: number,
): StockObstacleBox[] {
  return [
    {
      xMin: 110 - lineageHalf,
      xMax: 110 + lineageHalf,
      yMin: 126 - lineageHalf,
      yMax: 148,
    },
    {
      xMin: 110 - lineageHalf,
      xMax: childCenterX + lineageHalf,
      yMin: 126 - lineageHalf,
      yMax: 126 + lineageHalf,
    },
    {
      xMin: childCenterX - lineageHalf,
      xMax: childCenterX + lineageHalf,
      yMin: 126 - lineageHalf,
      yMax: 148,
    },
  ];
}

/**
 * Returns every visible decorative shape bounding box in
 * `specimen-aliquot-balance` for one frame pose, including tubes, rims,
 * liquid fills, and lineage brackets.
 */
export function getSpecimenObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<SpecimenFramePose>,
  metrics: Readonly<SpecimenThemeMetrics>,
): StockObstacleBox[] {
  if (!pose.visible) {
    return [];
  }
  const parentBoxes = _getTubeBoxes(110, pose.parentVolume, metrics);
  const childBoxes = input.aliquots.flatMap((_aliquot, index) => {
    const centerX = 250 + index * 130;
    const lineage = input.showLineage
      ? _getLineageBoxes(centerX, metrics.lineageHalf)
      : [];
    return [
      ...lineage,
      ..._getTubeBoxes(centerX, pose.aliquotVolumes[index], metrics),
    ];
  });
  return [...parentBoxes, ...childBoxes];
}
