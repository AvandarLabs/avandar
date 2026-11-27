import {
  getStormwaterDestinationOrder,
  type StormwaterFramePose,
  type StormwaterVolumes,
} from "../StormwaterStorageSpillTextGeometry";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { StormwaterObstacle } from "./clearStormwaterObstacleBands";

type FlowObstacleOptions = {
  overflowSide: Input["overflowSide"];
  volumes: Readonly<StormwaterVolumes>;
  pose: Readonly<StormwaterFramePose>;
  emphasisHalf: number;
};

function _getInfiltrationObstacles(
  volumes: Readonly<StormwaterVolumes>,
  outletProgress: number,
  emphasisHalf: number,
): StormwaterObstacle[] {
  if (volumes.infiltration <= 0) {
    return [];
  }
  const poolWidth =
    ((140 * volumes.infiltration) / volumes.incoming) * outletProgress;
  return [
    {
      shape: "box",
      box: {
        xMin: 390 - emphasisHalf,
        xMax: 390 + emphasisHalf,
        yMin: 380,
        yMax: 403 + emphasisHalf,
      },
      kind: "shape",
      motions: ["travel"],
    },
    {
      shape: "box",
      box: {
        xMin: 200,
        xMax: 390 + emphasisHalf,
        yMin: 403 - emphasisHalf,
        yMax: 403 + emphasisHalf,
      },
      kind: "shape",
      motions: ["travel"],
    },
    ...(poolWidth > 0
      ? [
          {
            shape: "box" as const,
            box: { xMin: 130, xMax: 130 + poolWidth, yMin: 400, yMax: 412 },
            kind: "static" as const,
            motions: ["travel" as const],
          },
        ]
      : []),
  ];
}

function _getDischargeObstacles(
  volumes: Readonly<StormwaterVolumes>,
  outletProgress: number,
  emphasisHalf: number,
): StormwaterObstacle[] {
  if (volumes.discharge <= 0) {
    return [];
  }
  const poolWidth =
    ((140 * volumes.discharge) / volumes.incoming) * outletProgress;
  return [
    {
      shape: "box",
      box: {
        xMin: 620,
        xMax: 720 + emphasisHalf,
        yMin: 360 - emphasisHalf,
        yMax: 360 + emphasisHalf,
      },
      kind: "shape",
      motions: ["travel"],
    },
    {
      shape: "box",
      box: {
        xMin: 720 - emphasisHalf,
        xMax: 720 + emphasisHalf,
        yMin: 360 - emphasisHalf,
        yMax: 400,
      },
      kind: "shape",
      motions: ["travel"],
    },
    ...(poolWidth > 0
      ? [
          {
            shape: "box" as const,
            box: { xMin: 650, xMax: 650 + poolWidth, yMin: 400, yMax: 412 },
            kind: "static" as const,
            motions: ["travel" as const],
          },
        ]
      : []),
  ];
}

function _getSpillPathObstacles(
  volumes: Readonly<StormwaterVolumes>,
  emphasisHalf: number,
): StormwaterObstacle[] {
  const boxes = [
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
  ];
  return boxes.map((box) => {
    return { shape: "box", box, kind: "shape", motions: ["travel"] };
  });
}

function _getSpillObstacles(
  volumes: Readonly<StormwaterVolumes>,
  spillProgress: number,
  emphasisHalf: number,
): StormwaterObstacle[] {
  if (volumes.overflow <= 0 || spillProgress <= 0) {
    return [];
  }
  const poolWidth =
    ((50 * volumes.overflow) / volumes.incoming) * spillProgress;
  const pool: StormwaterObstacle[] =
    poolWidth > 0
      ? [
          {
            shape: "box",
            box: {
              xMin: volumes.outside - 25,
              xMax: volumes.outside - 25 + poolWidth,
              yMin: 400,
              yMax: 412,
            },
            kind: "static",
            motions: ["travel"],
          },
        ]
      : [];
  return [..._getSpillPathObstacles(volumes, emphasisHalf), ...pool];
}

/**
 * Returns static circular key badge obstacles for both physical and caption
 * keys.
 */
export function getStormwaterKeyBadgeObstacles(
  overflowSide: Input["overflowSide"],
): StormwaterObstacle[] {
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
      shape: "circle",
      centerX: x,
      centerY: y,
      radius: 8,
      kind: "static",
      motions: [],
      ownerSlotId: slotId,
    };
  });
}

/**
 * Returns animated outlet paths, spill crest paths, and pools for one frame
 * pose in `stormwater-storage-spill`.
 */
export function getStormwaterFlowObstacleBoxes(
  options: Readonly<FlowObstacleOptions>,
): StormwaterObstacle[] {
  const { volumes, pose, emphasisHalf } = options;
  const outletObstacles =
    pose.outletProgress > 0
      ? [
          ..._getInfiltrationObstacles(
            volumes,
            pose.outletProgress,
            emphasisHalf,
          ),
          ..._getDischargeObstacles(volumes, pose.outletProgress, emphasisHalf),
        ]
      : [];
  return [
    ...outletObstacles,
    ..._getSpillObstacles(volumes, pose.spillProgress, emphasisHalf),
  ];
}
