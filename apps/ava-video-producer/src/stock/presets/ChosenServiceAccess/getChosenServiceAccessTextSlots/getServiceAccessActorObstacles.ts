import { getServiceAccessPolylineBounds } from "./getServiceAccessPolylineBounds";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceAccessFramePose } from "../ChosenServiceAccessTextGeometry";

/** Scaled stroke widths shared by Chosen Service Access obstacle builders. */
export type ServiceStrokeMetrics = Readonly<{
  hairline: number;
  defaultStroke: number;
  emphasis: number;
  barrier: number;
  person: number;
}>;

function _getWheelchairBodyObstacles(
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
): StockObstacleBox[] {
  const rearRadius = 20 + strokes.defaultStroke / 2;
  const frontRadius = 5 + strokes.defaultStroke / 2;
  return [
    ...getServiceAccessPolylineBounds({
      points: [
        { x: pose.participantX, y: pose.participantY - 45 },
        { x: pose.participantX, y: pose.participantY - 22 },
        { x: pose.participantX + 20, y: pose.participantY - 22 },
        { x: pose.participantX + 26, y: pose.frontY },
      ],
      strokeWidth: strokes.emphasis,
      lineCap: "round",
    }),
    {
      xMin: pose.participantX - 6 - rearRadius,
      xMax: pose.participantX - 6 + rearRadius,
      yMin: pose.rearY - rearRadius,
      yMax: pose.rearY + rearRadius,
    },
    {
      xMin: pose.participantX + 27 - frontRadius,
      xMax: pose.participantX + 27 + frontRadius,
      yMin: pose.frontY - frontRadius,
      yMax: pose.frontY + frontRadius,
    },
  ];
}

function _getWalkingBodyObstacles(
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
): StockObstacleBox[] {
  return [
    ...getServiceAccessPolylineBounds({
      points: [
        { x: pose.participantX, y: pose.participantY - 45 },
        { x: pose.participantX, y: pose.participantY - 20 },
        { x: pose.leftFootX, y: pose.leftFootY },
      ],
      strokeWidth: strokes.emphasis,
      lineCap: "round",
    }),
    ...getServiceAccessPolylineBounds({
      points: [
        { x: pose.participantX, y: pose.participantY - 20 },
        { x: pose.rightFootX, y: pose.rightFootY },
      ],
      strokeWidth: strokes.emphasis,
      lineCap: "round",
    }),
  ];
}

/** Returns static and moving obstacle boxes for the service staff figure. */
export function getServiceAccessStaffObstacles(
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
): { staticShapes: StockObstacleBox[]; motionShapes: StockObstacleBox[] } {
  const scale = 40 / 48;
  const strokeHalf = (strokes.person / 2) * scale;
  const personX = pose.doorX + 88;
  const personBox: StockObstacleBox = {
    xMin: personX - 10 * scale - strokeHalf,
    xMax: personX + 19 * scale + strokeHalf,
    yMin: 272 - 21 * scale - strokeHalf,
    yMax: 272 + 25 * scale + strokeHalf,
  };
  const armBoxes = getServiceAccessPolylineBounds({
    points: [
      { x: personX, y: 272 },
      { x: pose.doorX + 64, y: pose.staffHandY - 10 },
      { x: pose.staffHandX, y: pose.staffHandY },
    ],
    strokeWidth: strokes.emphasis,
  });
  const handBox: StockObstacleBox = {
    xMin: pose.staffHandX - 3,
    xMax: pose.staffHandX + 3,
    yMin: pose.staffHandY - 3,
    yMax: pose.staffHandY + 3,
  };
  return { staticShapes: [personBox], motionShapes: [...armBoxes, handBox] };
}

/** Returns moving obstacle boxes for the walking or wheelchair participant. */
export function getServiceAccessParticipantObstacles(
  input: Readonly<Input>,
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
): StockObstacleBox[] {
  const headRadius = 8 + strokes.emphasis / 2;
  const headBox: StockObstacleBox = {
    xMin: pose.participantX - headRadius,
    xMax: pose.participantX + headRadius,
    yMin: pose.participantY - 55 - headRadius,
    yMax: pose.participantY - 55 + headRadius,
  };
  const bodyBoxes =
    input.participantMobility === "wheelchair"
      ? _getWheelchairBodyObstacles(pose, strokes)
      : _getWalkingBodyObstacles(pose, strokes);
  const armBoxes = getServiceAccessPolylineBounds({
    points: [
      { x: pose.participantX, y: pose.participantY - 41 },
      {
        x: pose.participantX + (pose.handX - pose.participantX) * 0.5,
        y: pose.handY + 6,
      },
      { x: pose.handX, y: pose.handY },
    ],
    strokeWidth: strokes.emphasis,
    lineCap: "round",
  });
  const handBox: StockObstacleBox = {
    xMin: pose.handX - 3,
    xMax: pose.handX + 3,
    yMin: pose.handY - 3,
    yMax: pose.handY + 3,
  };
  return [headBox, ...bodyBoxes, ...armBoxes, handBox];
}
