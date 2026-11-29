import {
  ALLOCATION_UNIT_HALF_STROKE,
  getAllocationEnvelopeGeometry,
  type AllocationFramePose,
  type AllocationThemeMetrics,
} from "../PooledDonorAllocationTextGeometry";
import {
  getAllocationPolylineObstacles,
  type AllocationPoseObstacles,
} from "./getAllocationSegmentObstacles";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PooledDonorAllocation.schema";

type AllocationPoseObstacleOptions = {
  input: Input;
  pose: AllocationFramePose;
  metrics: AllocationThemeMetrics;
  excludeEnvelopeIndex?: number;
};

function _getPoolBox(): StockObstacleBox {
  const half = ALLOCATION_UNIT_HALF_STROKE;
  return {
    xMin: 248 - half,
    xMax: 903 + half,
    yMin: 232 - half,
    yMax: 336 + half,
  };
}

function _getExcludedEnvelopeObstacles(
  envelope: Readonly<ReturnType<typeof getAllocationEnvelopeGeometry>>,
  pose: Readonly<AllocationFramePose>,
): AllocationPoseObstacles {
  const half = ALLOCATION_UNIT_HALF_STROKE;
  const flapTop = envelope.top + 12 * (1 - pose.envelopeClose);
  const flap = getAllocationPolylineObstacles(
    [
      { x: envelope.x, y: envelope.top },
      { x: envelope.x + envelope.width / 2 - 9, y: envelope.top + 28 },
      { x: envelope.x + envelope.width - 18, y: envelope.top },
    ],
    half,
  );
  return {
    boxes: [
      {
        xMin: envelope.x - half,
        xMax: envelope.x + envelope.width - 18 + half,
        yMin: flapTop - half,
        yMax: flapTop + half,
      },
      ...flap.boxes,
    ],
    segments: flap.segments,
  };
}

function _getEnvelopeObstacles(
  input: Readonly<Input>,
  pose: Readonly<AllocationFramePose>,
  excludeIndex?: number,
): AllocationPoseObstacles {
  const half = ALLOCATION_UNIT_HALF_STROKE;
  const entries = input.requests.map((_request, index) => {
    const envelope = getAllocationEnvelopeGeometry(input, index);
    if (index === excludeIndex) {
      return _getExcludedEnvelopeObstacles(envelope, pose);
    }
    return {
      boxes: [
        {
          xMin: envelope.x - half,
          xMax: envelope.x + envelope.width - 18 + half,
          yMin: envelope.top - half,
          yMax: envelope.top + 42 + half,
        },
      ],
      segments: [],
    };
  });
  return {
    boxes: entries.flatMap((entry) => {
      return entry.boxes;
    }),
    segments: entries.flatMap((entry) => {
      return entry.segments;
    }),
  };
}

function _getDonorPersonAndHandBoxes(
  tray: AllocationFramePose["trays"][number],
  donorPersonHalf: number,
): StockObstacleBox[] {
  const personScale = 26 / 48;
  return [
    {
      xMin: tray.x - 24 - 10 * personScale - donorPersonHalf,
      xMax: tray.x - 24 + 10 * personScale + donorPersonHalf,
      yMin: 164 - 21 * personScale - donorPersonHalf,
      yMax: 164 + 25 * personScale + donorPersonHalf,
    },
    {
      xMin: tray.x - 23,
      xMax: tray.x - 17,
      yMin: tray.y + 19,
      yMax: tray.y + 25,
    },
  ];
}

function _getSingleDonorTrayObstacles(
  credits: number,
  tray: AllocationFramePose["trays"][number],
  metrics: Readonly<AllocationThemeMetrics>,
): AllocationPoseObstacles {
  const length = (credits - 1) * 32;
  const rightX = tray.x - 20 + (length + 40) * tray.cosine;
  const rightY = tray.y + (length + 40) * tray.sine + 22;
  const trayPoly = getAllocationPolylineObstacles(
    [
      { x: tray.x - 20, y: tray.y + 16 },
      { x: tray.x - 20, y: tray.y + 22 },
      { x: rightX, y: rightY },
      { x: rightX, y: rightY - 6 },
    ],
    metrics.defaultHalf,
  );
  const armPoly = getAllocationPolylineObstacles(
    [
      { x: tray.x - 24, y: 164 },
      { x: tray.x - 30, y: 175 },
      { x: tray.x - 20, y: tray.y + 22 },
    ],
    metrics.defaultHalf,
  );
  return {
    boxes: [
      ..._getDonorPersonAndHandBoxes(tray, metrics.donorPersonHalf),
      ...trayPoly.boxes,
      ...armPoly.boxes,
    ],
    segments: [...trayPoly.segments, ...armPoly.segments],
  };
}

function _getDonorTrayObstacles(
  input: Readonly<Input>,
  pose: Readonly<AllocationFramePose>,
  metrics: Readonly<AllocationThemeMetrics>,
): AllocationPoseObstacles {
  const entries = input.contributions.map((donor, index) => {
    return _getSingleDonorTrayObstacles(
      donor.credits,
      pose.trays[index],
      metrics,
    );
  });
  return {
    boxes: entries.flatMap((entry) => {
      return entry.boxes;
    }),
    segments: entries.flatMap((entry) => {
      return entry.segments;
    }),
  };
}

function _getCoordinatorBodyBoxes(
  pose: Readonly<AllocationFramePose>,
  coordinatorPersonHalf: number,
): StockObstacleBox[] {
  const { scoop } = pose;
  const scale = 32 / 48;
  return [
    {
      xMin: scoop.bodyX - 10 * scale - coordinatorPersonHalf,
      xMax: scoop.bodyX + 25 * scale + coordinatorPersonHalf,
      yMin: scoop.bodyY - 21 * scale - coordinatorPersonHalf,
      yMax: scoop.bodyY + 25 * scale + coordinatorPersonHalf,
    },
    {
      xMin: scoop.handX - 3.5,
      xMax: scoop.handX + 3.5,
      yMin: scoop.handY - 3.5,
      yMax: scoop.handY + 3.5,
    },
  ];
}

function _getCoordinatorObstacles(
  pose: Readonly<AllocationFramePose>,
  metrics: Readonly<AllocationThemeMetrics>,
): AllocationPoseObstacles {
  const { scoop } = pose;
  const arm = getAllocationPolylineObstacles(
    [
      { x: scoop.bodyX, y: scoop.bodyY },
      { x: scoop.bodyX - 12, y: scoop.handY - 4 },
      { x: scoop.handX, y: scoop.handY },
    ],
    metrics.armHalf,
  );
  const scoopPoly =
    scoop.opacity > 0
      ? getAllocationPolylineObstacles(
          [
            { x: scoop.left, y: scoop.top },
            { x: scoop.left, y: scoop.bottom },
            { x: scoop.right, y: scoop.bottom },
            { x: scoop.right, y: scoop.top },
          ],
          metrics.outlineHalf,
        )
      : { boxes: [], segments: [] };
  return {
    boxes: [
      ..._getCoordinatorBodyBoxes(pose, metrics.coordinatorPersonHalf),
      ...arm.boxes,
      ...scoopPoly.boxes,
    ],
    segments: [...arm.segments, ...scoopPoly.segments],
  };
}

function _getTokenBoxes(
  pose: Readonly<AllocationFramePose>,
  outlineHalf: number,
): StockObstacleBox[] {
  const radius = 17 + outlineHalf;
  return pose.tokens.flatMap((token) => {
    const circleBox: StockObstacleBox = {
      xMin: token.x - radius,
      xMax: token.x + radius,
      yMin: token.y - radius,
      yMax: token.y + radius,
    };
    const badgeBox: StockObstacleBox =
      token.earmarkedRequestId === undefined
        ? {
            xMin: token.x - 4,
            xMax: token.x + 4,
            yMin: token.y + 9,
            yMax: token.y + 17,
          }
        : {
            xMin: token.x - 7,
            xMax: token.x + 7,
            yMin: token.y + 8,
            yMax: token.y + 20,
          };
    return [circleBox, badgeBox];
  });
}

/** Collects pool, envelopes, trays, coordinator, scoop, and token obstacles. */
export function getAllocationObstacleBoxes(
  options: Readonly<AllocationPoseObstacleOptions>,
): AllocationPoseObstacles {
  const { input, pose, metrics, excludeEnvelopeIndex } = options;
  const envelopes = _getEnvelopeObstacles(input, pose, excludeEnvelopeIndex);
  const trays = _getDonorTrayObstacles(input, pose, metrics);
  const coordinator = _getCoordinatorObstacles(pose, metrics);
  return {
    boxes: [
      _getPoolBox(),
      ...envelopes.boxes,
      ...trays.boxes,
      ...coordinator.boxes,
      ..._getTokenBoxes(pose, metrics.outlineHalf),
    ],
    segments: [
      ...envelopes.segments,
      ...trays.segments,
      ...coordinator.segments,
    ],
  };
}
