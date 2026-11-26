import {
  getClosingDoorBox,
  type PrivateCaseFramePose,
  type PrivateCaseThemeMetrics,
} from "../PrivateCaseConversationTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PrivateCaseConversation.schema";

function _createHollowBoxWalls(
  x: number,
  y: number,
  width: number,
  height: number,
  half: number,
): StockObstacleBox[] {
  return [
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
}

function _createChairBox(originX: number, heavyHalf: number): StockObstacleBox {
  return {
    xMin: originX - heavyHalf,
    xMax: originX + 48 + heavyHalf,
    yMin: 397,
    yMax: Math.max(469, 451 + heavyHalf),
  };
}

function _getStaticObstacles(
  metrics: Readonly<PrivateCaseThemeMetrics>,
): StockObstacleBox[] {
  const { roomHalf, heavyHalf, jambHalf, personHalf } = metrics;
  return [
    ..._createHollowBoxWalls(48, 150, 550, 380, roomHalf),
    {
      xMin: 170 - roomHalf,
      xMax: 510 + roomHalf,
      yMin: 330 - roomHalf,
      yMax: 384 + roomHalf,
    },
    _createChairBox(310, heavyHalf),
    {
      xMin: 623 - jambHalf,
      xMax: 623 + jambHalf,
      yMin: 150,
      yMax: 310,
    },
    {
      xMin: 623 - jambHalf,
      xMax: 623 + jambHalf,
      yMin: 450,
      yMax: 510,
    },
    {
      xMin: 220 - 10 - personHalf,
      xMax: 220 + 12 + personHalf,
      yMin: 290 - 21 - personHalf,
      yMax: 290 + 24 + personHalf,
    },
    {
      xMin: 460 - 10 - personHalf,
      xMax: 460 + 19 + personHalf,
      yMin: 290 - 21 - personHalf,
      yMax: 290 + 24 + personHalf,
    },
  ];
}

function _getDynamicPoseObstacles(
  input: Readonly<Input>,
  pose: Readonly<PrivateCaseFramePose>,
  metrics: Readonly<PrivateCaseThemeMetrics>,
): StockObstacleBox[] {
  const { roomHalf, heavyHalf, doorHalf, personHalf } = metrics;
  const separatorObstacles: StockObstacleBox[] =
    input.partition === "screen"
      ? pose.closure > 0
        ? [
            {
              xMin: 617 - roomHalf,
              xMax: 629 + roomHalf,
              yMin: 310 - roomHalf,
              yMax: 310 + 140 * pose.closure + roomHalf,
            },
          ]
        : []
      : [getClosingDoorBox(pose.closure, doorHalf)];
  if (pose.waitingOpacity <= 0) {
    return separatorObstacles;
  }
  const supporterBox: StockObstacleBox = {
    xMin: pose.supporterX - (pose.isWalking ? 12 : 10) - personHalf,
    xMax: pose.supporterX + (pose.isWalking ? 10 : 12) + personHalf,
    yMin: pose.supporterY - 21 - personHalf,
    yMax: pose.supporterY + (pose.isWalking ? 23 : 24) + personHalf,
  };
  return [
    ...separatorObstacles,
    ..._createHollowBoxWalls(650, 150, 262, 380, roomHalf),
    _createChairBox(760, heavyHalf),
    supporterBox,
  ];
}

/**
 * Returns every static and animated obstacle box for one frame of
 * `private-case-conversation`, optionally shifted by `-deltaX` for a moving
 * text slot.
 */
export function getPrivateCaseObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<PrivateCaseFramePose>,
  metrics: Readonly<PrivateCaseThemeMetrics>,
  deltaX = 0,
): StockObstacleBox[] {
  const raw = [
    ..._getStaticObstacles(metrics),
    ..._getDynamicPoseObstacles(input, pose, metrics),
  ];
  if (deltaX === 0) {
    return raw;
  }
  return raw.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin,
      yMax: box.yMax,
    };
  });
}
