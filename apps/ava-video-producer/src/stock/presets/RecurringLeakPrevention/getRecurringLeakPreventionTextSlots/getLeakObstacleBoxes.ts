import {
  getStrokedSegmentBox,
  getTighteningToolBox,
} from "./getLeakToolObstacles";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../RecurringLeakPrevention.schema";
import type {
  LeakFramePose,
  LeakThemeMetrics,
} from "../RecurringLeakPreventionTextGeometry";

type LeakObstacleOptions = {
  input: Input;
  timeline: readonly LeakFramePose[];
  metrics: LeakThemeMetrics;
  isSlotVisible: (pose: Readonly<LeakFramePose>) => boolean;
};

function _getPipeWallObstacles(
  metrics: Readonly<LeakThemeMetrics>,
): StockObstacleBox[] {
  const { pipeWallHalf } = metrics;
  return [
    {
      xMin: 200,
      xMax: 750 + pipeWallHalf,
      yMin: 245 - pipeWallHalf,
      yMax: 245 + pipeWallHalf,
    },
    {
      xMin: 750 - pipeWallHalf,
      xMax: 750 + pipeWallHalf,
      yMin: 245 - pipeWallHalf,
      yMax: 340,
    },
    {
      xMin: 200,
      xMax: 720 + pipeWallHalf,
      yMin: 275 - pipeWallHalf,
      yMax: 275 + pipeWallHalf,
    },
    {
      xMin: 720 - pipeWallHalf,
      xMax: 720 + pipeWallHalf,
      yMin: 275 - pipeWallHalf,
      yMax: 340,
    },
  ];
}

function _getPipeFittingObstacles(
  metrics: Readonly<LeakThemeMetrics>,
): StockObstacleBox[] {
  const { flangeHalf, outletCapHalf } = metrics;
  return [
    { xMin: 473 - flangeHalf, xMax: 473 + flangeHalf, yMin: 235, yMax: 285 },
    { xMin: 487 - flangeHalf, xMax: 487 + flangeHalf, yMin: 235, yMax: 285 },
    {
      xMin: 720,
      xMax: 750,
      yMin: 340 - outletCapHalf,
      yMax: 340 + outletCapHalf,
    },
  ];
}

function _getOutletFlowObstacles(
  metrics: Readonly<LeakThemeMetrics>,
): StockObstacleBox[] {
  const { flangeHalf, emphasisHalf } = metrics;
  return [
    {
      xMin: 220,
      xMax: 735 + flangeHalf,
      yMin: 260 - flangeHalf,
      yMax: 260 + flangeHalf,
    },
    {
      xMin: 735 - flangeHalf,
      xMax: 735 + flangeHalf,
      yMin: 260 - flangeHalf,
      yMax: 430,
    },
    {
      xMin: 720,
      xMax: 750,
      yMin: 440 - emphasisHalf,
      yMax: 440 + emphasisHalf,
    },
  ];
}

function _getWorkerPersonObstacles(
  metrics: Readonly<LeakThemeMetrics>,
): StockObstacleBox[] {
  const personScale = 80 / 48;
  const strokeHalf = metrics.personStrokeHalf;
  return [
    {
      xMin: 175 - 7 * personScale - strokeHalf,
      xMax: 175 + 7 * personScale + strokeHalf,
      yMin: 370 - 21 * personScale - strokeHalf,
      yMax: 370 - 7 * personScale + strokeHalf,
    },
    {
      xMin: 175 - 10 * personScale - strokeHalf,
      xMax: 175 + 10 * personScale + strokeHalf,
      yMin: 370 - 4 * personScale - strokeHalf,
      yMax: 370 + 25 * personScale + strokeHalf,
    },
    {
      xMin: 175 + 9 * personScale - strokeHalf,
      xMax: 175 + 19 * personScale + strokeHalf,
      yMin: 370 + 5 * personScale - strokeHalf,
      yMax: 370 + 16 * personScale + strokeHalf,
    },
  ];
}

function _getDropAndHandObstacles(
  pose: Readonly<LeakFramePose>,
  metrics: Readonly<LeakThemeMetrics>,
): StockObstacleBox[] {
  const dropBoxes = pose.sideLeakVisible
    ? [0, 1, 2].map((dropIndex) => {
        const dropPhase = (((pose.frame + dropIndex * 10) % 30) + 30) % 30;
        const dropCenterY = 300 + (dropPhase / 30) * 110;
        return {
          xMin: 476,
          xMax: 484,
          yMin: dropCenterY - 4,
          yMax: dropCenterY + 4,
        };
      })
    : [];
  const workerBoxes = pose.workerVisible
    ? [
        getStrokedSegmentBox({
          startX: 175,
          startY: 370,
          endX: pose.handPositionX,
          endY: pose.handPositionY,
          halfStroke: metrics.heavyHalf,
        }),
        {
          xMin: pose.handPositionX - 5,
          xMax: pose.handPositionX + 5,
          yMin: pose.handPositionY - 5,
          yMax: pose.handPositionY + 5,
        },
      ]
    : [];
  return [...dropBoxes, ...workerBoxes];
}

function _getTrayAndGestureObstacles(
  input: Readonly<Input>,
  pose: Readonly<LeakFramePose>,
  metrics: Readonly<LeakThemeMetrics>,
): StockObstacleBox[] {
  const trayBoxes = pose.trayVisible
    ? [
        {
          xMin: pose.trayCenterX - 80 - metrics.emphasisHalf,
          xMax: pose.trayCenterX + 80 + metrics.emphasisHalf,
          yMin: 430 - metrics.emphasisHalf,
          yMax: 454 + metrics.emphasisHalf,
        },
      ]
    : [];
  if (!pose.jointRepairVisible) {
    return trayBoxes;
  }
  if (input.repair.gesture === "tighten") {
    return [
      ...trayBoxes,
      getTighteningToolBox(pose.interventionProgress, metrics.flangeHalf),
    ];
  }
  const sealLeft = 430 + (471 - 430) * pose.interventionProgress;
  return [
    ...trayBoxes,
    {
      xMin: sealLeft - metrics.emphasisHalf,
      xMax: sealLeft + 18 + metrics.emphasisHalf,
      yMin: 238 - metrics.emphasisHalf,
      yMax: 282 + metrics.emphasisHalf,
    },
  ];
}

function _getStaticFrameObstacles(
  visiblePoses: readonly LeakFramePose[],
  metrics: Readonly<LeakThemeMetrics>,
): StockObstacleBox[] {
  const hasPipe = visiblePoses.some((pose) => {
    return pose.pipeVisible;
  });
  const hasFlow = visiblePoses.some((pose) => {
    return pose.outletFlowVisible;
  });
  const hasWorker = visiblePoses.some((pose) => {
    return pose.workerVisible;
  });
  const hasJoint = visiblePoses.some((pose) => {
    return pose.jointRepairVisible;
  });
  return [
    ...(hasPipe
      ? [
          ..._getPipeWallObstacles(metrics),
          ..._getPipeFittingObstacles(metrics),
        ]
      : []),
    ...(hasFlow ? _getOutletFlowObstacles(metrics) : []),
    ...(hasWorker ? _getWorkerPersonObstacles(metrics) : []),
    ...(hasJoint
      ? [
          {
            xMin: 462 - metrics.heavyHalf,
            xMax: 498 + metrics.heavyHalf,
            yMin: 242 - metrics.heavyHalf,
            yMax: 278 + metrics.heavyHalf,
          },
        ]
      : []),
  ];
}

/** Collects all coexisting pipe, worker, tray, and repair obstacle boxes. */
export function getLeakObstacleBoxes(
  options: Readonly<LeakObstacleOptions>,
): StockObstacleBox[] {
  const { input, timeline, metrics, isSlotVisible } = options;
  const visiblePoses = timeline.filter((pose) => {
    return isSlotVisible(pose);
  });
  return [
    ..._getStaticFrameObstacles(visiblePoses, metrics),
    ...visiblePoses.flatMap((pose) => {
      return [
        ..._getDropAndHandObstacles(pose, metrics),
        ..._getTrayAndGestureObstacles(input, pose, metrics),
      ];
    }),
  ];
}
