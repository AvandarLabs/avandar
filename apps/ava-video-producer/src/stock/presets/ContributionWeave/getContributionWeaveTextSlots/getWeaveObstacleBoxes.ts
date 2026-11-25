import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ContributionWeave.schema";
import type {
  WeaveFramePose,
  WeaveThemeMetrics,
} from "../ContributionWeaveTextGeometry";

function _getWarpBoxes(
  input: Readonly<Input>,
  pose: Readonly<WeaveFramePose>,
): StockObstacleBox[] {
  const numWarp = input.warp.length;
  return input.warp.flatMap((_item, index) => {
    if (!pose.warpVisible[index]) {
      return [];
    }
    const centerX = 400 + (index * 400) / (numWarp - 1);
    const height = pose.warpHeights[index];
    return [
      ...(height > 0
        ? [
            {
              xMin: centerX - 24,
              xMax: centerX + 24,
              yMin: 180,
              yMax: 180 + height,
            },
          ]
        : []),
      ...(input.showContributorEnds
        ? [{ xMin: centerX - 24, xMax: centerX + 24, yMin: 150, yMax: 180 }]
        : []),
    ];
  });
}

function _getWeftBoxes(
  input: Readonly<Input>,
  pose: Readonly<WeaveFramePose>,
): StockObstacleBox[] {
  const numWeft = input.weft.length;
  return input.weft.flatMap((_item, index) => {
    if (!pose.weftVisible[index]) {
      return [];
    }
    const centerY = 240 + (index * 180) / (numWeft - 1);
    const width = pose.weftWidths[index];
    return [
      ...(width > 0
        ? [
            {
              xMin: 330,
              xMax: 330 + width,
              yMin: centerY - 24,
              yMax: centerY + 24,
            },
          ]
        : []),
      ...(input.showContributorEnds
        ? [{ xMin: 300, xMax: 330, yMin: centerY - 24, yMax: centerY + 24 }]
        : []),
    ];
  });
}

/** Collects every loom, warp, weft, and contributor-end obstacle at `pose`. */
export function getWeaveObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<WeaveFramePose>,
  metrics: Readonly<WeaveThemeMetrics>,
): StockObstacleBox[] {
  const half = metrics.loomStrokeHalf;
  return [
    ...(pose.loomVisible
      ? [
          {
            xMin: 320 - half,
            xMax: 870 + half,
            yMin: 180 - half,
            yMax: 480 + half,
          },
        ]
      : []),
    ..._getWarpBoxes(input, pose),
    ..._getWeftBoxes(input, pose),
  ];
}
