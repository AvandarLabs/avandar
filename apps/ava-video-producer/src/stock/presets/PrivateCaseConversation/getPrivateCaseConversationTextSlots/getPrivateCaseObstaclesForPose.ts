import { getPrivateCasePolylinePolygons } from "./getPrivateCasePolylinePolygons";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PrivateCaseConversation.schema";
import type {
  PrivateCaseFramePose,
  PrivateCaseMotionKind,
  PrivateCaseObstacle,
  PrivateCaseObstacleKind,
  PrivateCasePoint,
  PrivateCaseThemeMetrics,
} from "../PrivateCaseConversationTextGeometry";

const STATIC_MOTIONS: readonly PrivateCaseMotionKind[] = [];
const ENTRANCE_MOTIONS: readonly PrivateCaseMotionKind[] = ["entrance"];
const REVEAL_MOTIONS: readonly PrivateCaseMotionKind[] = ["reveal"];

function _createBox(
  box: StockObstacleBox,
  kind: PrivateCaseObstacleKind,
  motions: readonly PrivateCaseMotionKind[],
): PrivateCaseObstacle {
  return { shape: "box", box, kind, motions };
}

function _createHollowBoxWalls(
  rect: Readonly<StockTextRectangle>,
  half: number,
  motions: readonly PrivateCaseMotionKind[],
): PrivateCaseObstacle[] {
  const { x, y, width, height } = rect;
  const boxes: readonly StockObstacleBox[] = [
    { xMin: x - half, xMax: x + width + half, yMin: y - half, yMax: y + half },
    {
      xMin: x - half,
      xMax: x + width + half,
      yMin: y + height - half,
      yMax: y + height + half,
    },
    { xMin: x - half, xMax: x + half, yMin: y - half, yMax: y + height + half },
    {
      xMin: x + width - half,
      xMax: x + width + half,
      yMin: y - half,
      yMax: y + height + half,
    },
  ];
  return boxes.map((box) => {
    return _createBox(box, "box", motions);
  });
}

function _createChairObstacle(
  originX: number,
  heavyHalf: number,
  motions: readonly PrivateCaseMotionKind[],
): PrivateCaseObstacle {
  return _createBox(
    {
      xMin: originX - heavyHalf,
      xMax: originX + 48 + heavyHalf,
      yMin: 397,
      yMax: Math.max(469, 451 + heavyHalf),
    },
    "shape",
    motions,
  );
}

function _createDoorObstacles(
  closure: number,
  doorHalf: number,
): PrivateCaseObstacle[] {
  const tipX = 623 + 90 * (1 - closure);
  const tipY = 310 + 140 * closure;
  const vertices: readonly PrivateCasePoint[] = [
    { x: 623, y: 310 },
    { x: tipX, y: tipY },
    { x: tipX + 8, y: tipY },
    { x: 631, y: 310 },
  ];
  const strokePolygons = getPrivateCasePolylinePolygons({
    points: vertices,
    halfStroke: doorHalf,
    closed: true,
  });
  return [
    {
      shape: "polygon",
      kind: "shape",
      motions: ENTRANCE_MOTIONS,
      points: vertices,
    },
    ...strokePolygons.map((points): PrivateCaseObstacle => {
      return {
        shape: "polygon",
        kind: "shape",
        motions: ENTRANCE_MOTIONS,
        points,
      };
    }),
  ];
}

function _getStaticPeopleAndJambs(
  metrics: Readonly<PrivateCaseThemeMetrics>,
): PrivateCaseObstacle[] {
  const { jambHalf, personHalf } = metrics;
  return [
    _createBox(
      { xMin: 623 - jambHalf, xMax: 623 + jambHalf, yMin: 150, yMax: 310 },
      "shape",
      STATIC_MOTIONS,
    ),
    _createBox(
      { xMin: 623 - jambHalf, xMax: 623 + jambHalf, yMin: 450, yMax: 510 },
      "shape",
      STATIC_MOTIONS,
    ),
    _createBox(
      {
        xMin: 220 - 10 - personHalf,
        xMax: 220 + 12 + personHalf,
        yMin: 290 - 21 - personHalf,
        yMax: 290 + 24 + personHalf,
      },
      "plain",
      STATIC_MOTIONS,
    ),
    _createBox(
      {
        xMin: 460 - 10 - personHalf,
        xMax: 460 + 19 + personHalf,
        yMin: 290 - 21 - personHalf,
        yMax: 290 + 24 + personHalf,
      },
      "plain",
      STATIC_MOTIONS,
    ),
  ];
}

function _getStaticObstacles(
  metrics: Readonly<PrivateCaseThemeMetrics>,
): PrivateCaseObstacle[] {
  const { roomHalf, heavyHalf } = metrics;
  return [
    ..._createHollowBoxWalls(
      { x: 48, y: 150, width: 550, height: 380 },
      roomHalf,
      STATIC_MOTIONS,
    ),
    _createBox(
      {
        xMin: 170 - roomHalf,
        xMax: 510 + roomHalf,
        yMin: 330 - roomHalf,
        yMax: 384 + roomHalf,
      },
      "box",
      STATIC_MOTIONS,
    ),
    _createChairObstacle(310, heavyHalf, STATIC_MOTIONS),
    ..._getStaticPeopleAndJambs(metrics),
  ];
}

function _getSeparatorObstacles(
  input: Readonly<Input>,
  pose: Readonly<PrivateCaseFramePose>,
  metrics: Readonly<PrivateCaseThemeMetrics>,
): PrivateCaseObstacle[] {
  if (input.partition === "door") {
    return _createDoorObstacles(pose.closure, metrics.doorHalf);
  }
  if (pose.closure <= 0) {
    return [];
  }
  return [
    _createBox(
      {
        xMin: 617 - metrics.roomHalf,
        xMax: 629 + metrics.roomHalf,
        yMin: 310 - metrics.roomHalf,
        yMax: 310 + 140 * pose.closure + metrics.roomHalf,
      },
      "box",
      ENTRANCE_MOTIONS,
    ),
  ];
}

function _getDynamicPoseObstacles(
  input: Readonly<Input>,
  pose: Readonly<PrivateCaseFramePose>,
  metrics: Readonly<PrivateCaseThemeMetrics>,
): PrivateCaseObstacle[] {
  const separatorObstacles = _getSeparatorObstacles(input, pose, metrics);
  if (pose.waitingOpacity <= 0) {
    return separatorObstacles;
  }
  const waitingMotions = input.showWaitingSupporter
    ? STATIC_MOTIONS
    : REVEAL_MOTIONS;
  const supporterMotions: readonly PrivateCaseMotionKind[] =
    input.showWaitingSupporter
      ? ["travel", "entrance"]
      : ["travel", "entrance", "reveal"];
  return [
    ...separatorObstacles,
    ..._createHollowBoxWalls(
      { x: 650, y: 150, width: 262, height: 380 },
      metrics.roomHalf,
      waitingMotions,
    ),
    _createChairObstacle(760, metrics.heavyHalf, waitingMotions),
    _createBox(
      {
        xMin: pose.supporterX - (pose.isWalking ? 12 : 10) - metrics.personHalf,
        xMax: pose.supporterX + (pose.isWalking ? 10 : 12) + metrics.personHalf,
        yMin: pose.supporterY - 21 - metrics.personHalf,
        yMax: pose.supporterY + (pose.isWalking ? 23 : 24) + metrics.personHalf,
      },
      "plain",
      supporterMotions,
    ),
  ];
}

function _shiftObstacle(
  obstacle: PrivateCaseObstacle,
  deltaX: number,
): PrivateCaseObstacle {
  if (obstacle.shape === "box") {
    return {
      ...obstacle,
      box: {
        xMin: obstacle.box.xMin - deltaX,
        xMax: obstacle.box.xMax - deltaX,
        yMin: obstacle.box.yMin,
        yMax: obstacle.box.yMax,
      },
    };
  }
  return {
    ...obstacle,
    points: obstacle.points.map((point) => {
      return { x: point.x - deltaX, y: point.y };
    }),
  };
}

/**
 * Returns every static and animated obstacle for one frame of
 * `private-case-conversation`, optionally shifted by `-deltaX` for a moving
 * text slot.
 */
export function getPrivateCaseObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<PrivateCaseFramePose>,
  metrics: Readonly<PrivateCaseThemeMetrics>,
  deltaX = 0,
): PrivateCaseObstacle[] {
  const raw = [
    ..._getStaticObstacles(metrics),
    ..._getDynamicPoseObstacles(input, pose, metrics),
  ];
  if (deltaX === 0) {
    return raw;
  }
  return raw.map((obstacle) => {
    return _shiftObstacle(obstacle, deltaX);
  });
}
