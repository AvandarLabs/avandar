import {
  getStormwaterDestinationOrder,
  type StormwaterFramePose,
  type StormwaterVolumes,
} from "../StormwaterStorageSpillTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../StormwaterStorageSpill.schema";

/** Obstacle box optionally owned by a circular key badge slot. */
export type StormwaterOwnedObstacle = StockObstacleBox &
  Readonly<{
    ownerSlotId?: string;
  }>;

type FlowObstacleOptions = {
  overflowSide: Input["overflowSide"];
  volumes: Readonly<StormwaterVolumes>;
  pose: Readonly<StormwaterFramePose>;
  emphasisHalf: number;
};

function _getOutletBoxes(
  volumes: Readonly<StormwaterVolumes>,
  outletProgress: number,
  emphasisHalf: number,
): StockObstacleBox[] {
  if (outletProgress <= 0) {
    return [];
  }
  const infiltration: StockObstacleBox[] =
    volumes.infiltration > 0
      ? [
          {
            xMin: 390 - emphasisHalf,
            xMax: 390 + emphasisHalf,
            yMin: 380,
            yMax: 403 + emphasisHalf,
          },
          {
            xMin: 200,
            xMax: 390 + emphasisHalf,
            yMin: 403 - emphasisHalf,
            yMax: 403 + emphasisHalf,
          },
          {
            xMin: 130,
            xMax:
              130 +
              ((140 * volumes.infiltration) / volumes.incoming) *
                outletProgress,
            yMin: 400,
            yMax: 412,
          },
        ]
      : [];
  const discharge: StockObstacleBox[] =
    volumes.discharge > 0
      ? [
          {
            xMin: 620,
            xMax: 720 + emphasisHalf,
            yMin: 360 - emphasisHalf,
            yMax: 360 + emphasisHalf,
          },
          {
            xMin: 720 - emphasisHalf,
            xMax: 720 + emphasisHalf,
            yMin: 360 - emphasisHalf,
            yMax: 400,
          },
          {
            xMin: 650,
            xMax:
              650 +
              ((140 * volumes.discharge) / volumes.incoming) * outletProgress,
            yMin: 400,
            yMax: 412,
          },
        ]
      : [];
  return [...infiltration, ...discharge];
}

function _getSpillBoxes(
  volumes: Readonly<StormwaterVolumes>,
  spillProgress: number,
  emphasisHalf: number,
): StockObstacleBox[] {
  if (volumes.overflow <= 0 || spillProgress <= 0) {
    return [];
  }
  return [
    {
      xMin: volumes.crest - emphasisHalf,
      xMax: volumes.crest + emphasisHalf,
      yMin: volumes.lip - 10 - emphasisHalf,
      yMax: volumes.lip + 10,
    },
    {
      xMin: Math.min(volumes.crest, volumes.outside) - emphasisHalf,
      xMax: Math.max(volumes.crest, volumes.outside) + emphasisHalf,
      yMin: volumes.lip - 10 - emphasisHalf,
      yMax: volumes.lip - 10 + emphasisHalf,
    },
    {
      xMin: volumes.outside - emphasisHalf,
      xMax: volumes.outside + emphasisHalf,
      yMin: volumes.lip - 10 - emphasisHalf,
      yMax: 400,
    },
    {
      xMin: volumes.outside - 25,
      xMax:
        volumes.outside -
        25 +
        ((50 * volumes.overflow) / volumes.incoming) * spillProgress,
      yMin: 400,
      yMax: 412,
    },
  ];
}

function _getKeyBadgeBoxes(
  overflowSide: Input["overflowSide"],
): StormwaterOwnedObstacle[] {
  const physicalKeys = [
    { slotId: "keys.physical.infiltration", x: 112, y: 390 },
    { slotId: "keys.physical.discharge", x: 632, y: 390 },
    { slotId: "keys.physical.detained", x: 600, y: 392 },
    {
      slotId: "keys.physical.overflow",
      x: overflowSide === "left" ? 37 : 837,
      y: 390,
    },
  ];
  const captionKeys = getStormwaterDestinationOrder(overflowSide).map(
    (destination, index) => {
      return {
        slotId: `keys.caption.${destination}`,
        x: 40 + index * 220,
        y: 436,
      };
    },
  );
  return [...physicalKeys, ...captionKeys].map(({ slotId, x, y }) => {
    return {
      ownerSlotId: slotId,
      xMin: x - 8,
      xMax: x + 8,
      yMin: y - 8,
      yMax: y + 8,
    };
  });
}

/**
 * Returns outlet paths, spill crest paths, pools, and key badge circles for
 * one frame pose in `stormwater-storage-spill`.
 */
export function getStormwaterFlowObstacleBoxes(
  options: Readonly<FlowObstacleOptions>,
): StormwaterOwnedObstacle[] {
  const { overflowSide, volumes, pose, emphasisHalf } = options;
  return [
    ..._getOutletBoxes(volumes, pose.outletProgress, emphasisHalf),
    ..._getSpillBoxes(volumes, pose.spillProgress, emphasisHalf),
    ..._getKeyBadgeBoxes(overflowSide),
  ];
}
