import type { Input } from "../SpecimenAliquotBalance.schema";
import type {
  SpecimenFramePose,
  SpecimenMotionKind,
  SpecimenThemeMetrics,
} from "../SpecimenAliquotBalanceTextGeometry";
import type { SpecimenObstacle } from "./clearSpecimenObstacleBands";

function _getLiquidObstacles(
  centerX: number,
  volume: number,
  isAnimated: boolean,
): SpecimenObstacle[] {
  if (volume <= 0) {
    return [];
  }
  const motions: readonly SpecimenMotionKind[] = isAnimated ? ["entrance"] : [];
  return [
    {
      box: {
        xMin: centerX - 20,
        xMax: centerX + 20,
        yMin: 270 - volume * 9,
        yMax: 270,
      },
      kind: "static",
      motions,
    },
  ];
}

function _getStaticTubeObstacles(
  centerX: number,
  metrics: Readonly<SpecimenThemeMetrics>,
): SpecimenObstacle[] {
  const { tubeHalf, rimHalf } = metrics;
  return [
    {
      box: {
        xMin: centerX - 25 - tubeHalf,
        xMax: centerX + 25 + tubeHalf,
        yMin: 148 - tubeHalf,
        yMax: 278 + tubeHalf,
      },
      kind: "shape",
      motions: [],
    },
    {
      box: {
        xMin: centerX - 29,
        xMax: centerX + 29,
        yMin: 146 - rimHalf,
        yMax: 146 + rimHalf,
      },
      kind: "shape",
      motions: [],
    },
  ];
}

function _getLineageObstacles(
  childCenterX: number,
  lineageHalf: number,
): SpecimenObstacle[] {
  return [
    {
      box: {
        xMin: 110 - lineageHalf,
        xMax: 110 + lineageHalf,
        yMin: 126 - lineageHalf,
        yMax: 148,
      },
      kind: "shape",
      motions: [],
    },
    {
      box: {
        xMin: 110 - lineageHalf,
        xMax: childCenterX + lineageHalf,
        yMin: 126 - lineageHalf,
        yMax: 126 + lineageHalf,
      },
      kind: "shape",
      motions: [],
    },
    {
      box: {
        xMin: childCenterX - lineageHalf,
        xMax: childCenterX + lineageHalf,
        yMin: 126 - lineageHalf,
        yMax: 148,
      },
      kind: "shape",
      motions: [],
    },
  ];
}

function _getStaticSpecimenObstacles(
  input: Readonly<Input>,
  metrics: Readonly<SpecimenThemeMetrics>,
): SpecimenObstacle[] {
  const childObstacles = input.aliquots.flatMap((_aliquot, index) => {
    const centerX = 250 + index * 130;
    const lineage = input.showLineage
      ? _getLineageObstacles(centerX, metrics.lineageHalf)
      : [];
    return [...lineage, ..._getStaticTubeObstacles(centerX, metrics)];
  });
  return [..._getStaticTubeObstacles(110, metrics), ...childObstacles];
}

function _getDynamicLiquidObstacles(
  input: Readonly<Input>,
  pose: Readonly<SpecimenFramePose>,
): SpecimenObstacle[] {
  const parentAnimated = Math.abs(pose.transferred) > 1e-9;
  const parentLiquid = _getLiquidObstacles(
    110,
    pose.parentVolume,
    parentAnimated,
  );
  const childLiquids = input.aliquots.flatMap((_aliquot, index) => {
    const centerX = 250 + index * 130;
    const childAnimated = Math.abs(pose.aliquotProgresses[index]) > 1e-9;
    return _getLiquidObstacles(
      centerX,
      pose.aliquotVolumes[index],
      childAnimated,
    );
  });
  return [...parentLiquid, ...childLiquids];
}

/**
 * Returns deduplicated static and per-pose dynamic liquid obstacles across
 * `poses` for `specimen-aliquot-balance`.
 */
export function getSpecimenObstaclesForPoses(
  input: Readonly<Input>,
  poses: readonly SpecimenFramePose[],
  metrics: Readonly<SpecimenThemeMetrics>,
): SpecimenObstacle[] {
  if (poses.length === 0) {
    return [];
  }
  const seenKeys = new Set<string>();
  const dynamicObstacles = poses.flatMap((pose) => {
    const key = `${pose.parentVolume.toFixed(4)}:${pose.aliquotVolumes
      .map((volume) => {
        return volume.toFixed(4);
      })
      .join(",")}`;
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    return _getDynamicLiquidObstacles(input, pose);
  });
  return [..._getStaticSpecimenObstacles(input, metrics), ...dynamicObstacles];
}
