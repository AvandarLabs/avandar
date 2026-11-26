import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getServiceAccessXFromIndex,
  type ServiceAccessFramePose,
} from "../ChosenServiceAccessTextGeometry";
import { getServiceAccessPolylineBounds } from "./getServiceAccessPolylineBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ChosenServiceAccess.schema";

type ServiceStrokeMetrics = Readonly<{
  hairline: number;
  defaultStroke: number;
  emphasis: number;
  barrier: number;
  person: number;
}>;

type PoseObstacleOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  pose: Readonly<ServiceAccessFramePose>;
};

const DEFAULT_STROKE_HALF = 0.5;
const WATER_CAP_NORMAL_Y = 20 / Math.hypot(20, 24);
const WATER_BOTTOM_MITER = Math.hypot(20, 3) / 20;

function _getStrokeMetrics(theme: ResolvedVideoTheme): ServiceStrokeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { stroke } = theme.semantic;
  return {
    hairline: scales.stroke(stroke.hairline),
    defaultStroke: scales.stroke(stroke.default),
    emphasis: scales.stroke(stroke.emphasis),
    barrier: scales.stroke(5),
    person: scales.stroke(2.5),
  };
}

function _getSymbolObstacles(
  symbol: Input["services"][number]["symbol"],
  x: number,
): StockObstacleBox[] {
  if (symbol === "shelter") {
    return [
      getServiceAccessPolylineBounds({
        points: [
          { x: x - 18, y: 184 },
          { x, y: 168 },
          { x: x + 18, y: 184 },
        ],
        strokeWidth: 1,
      }),
    ];
  }
  if (symbol === "water") {
    return [
      {
        xMin: x - 10 - DEFAULT_STROKE_HALF,
        xMax: x + 10 + DEFAULT_STROKE_HALF,
        yMin: 163 - DEFAULT_STROKE_HALF * WATER_CAP_NORMAL_Y,
        yMax: 190 + DEFAULT_STROKE_HALF * WATER_BOTTOM_MITER,
      },
    ];
  }
  return [
    { xMin: x - 2, xMax: x + 2, yMin: 169, yMax: 173 },
    { xMin: x - 1, xMax: x + 1, yMin: 178, yMax: 190 },
  ];
}

function _getServiceEntranceObstacles(
  input: Readonly<Input>,
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
): StockObstacleBox[] {
  return input.services.flatMap((service, index) => {
    const x = getServiceAccessXFromIndex(index, input.services.length);
    const change = index === pose.chosenIndex ? pose.change : 0;
    const doorBox: StockObstacleBox = {
      xMin: x - 68 - DEFAULT_STROKE_HALF,
      xMax: x + 68 + DEFAULT_STROKE_HALF,
      yMin: 194 - DEFAULT_STROKE_HALF,
      yMax: pose.threshold + 14 + DEFAULT_STROKE_HALF,
    };
    const barrierBox =
      input.accessChange === "unfold-ramp"
        ? getServiceAccessPolylineBounds({
            points: [
              { x: x - 42, y: 326 },
              { x: x - 42 - 58 * change, y: 246 + (356 - 246) * change },
            ],
            strokeWidth: strokes.barrier,
          })
        : getServiceAccessPolylineBounds({
            points: [
              { x: x - 30 + change * 94, y: 356 },
              { x: x + 30 + change * 94, y: 356 },
              { x: x + 30 + change * 94, y: 318 },
              { x: x - 30 + change * 94, y: 318 },
            ],
            strokeWidth: strokes.barrier,
            closed: true,
          });
    const thresholdBox =
      input.accessChange === "unfold-ramp"
        ? getServiceAccessPolylineBounds({
            points: [
              { x: x - 42, y: 356 },
              { x: x - 42, y: 326 },
              { x: x + 42, y: 326 },
            ],
            strokeWidth: strokes.emphasis,
          })
        : {
            xMin: x - 42,
            xMax: x + 42,
            yMin: 356 - strokes.emphasis / 2,
            yMax: 356 + strokes.emphasis / 2,
          };
    return [
      ..._getSymbolObstacles(service.symbol, x),
      doorBox,
      barrierBox,
      thresholdBox,
    ];
  });
}

function _getStaffObstacles(
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
): StockObstacleBox[] {
  const scale = 40 / 48;
  const strokeHalf = (strokes.person / 2) * scale;
  const personX = pose.doorX + 88;
  const personBox: StockObstacleBox = {
    xMin: personX - 10 * scale - strokeHalf,
    xMax: personX + 19 * scale + strokeHalf,
    yMin: 272 - 21 * scale - strokeHalf,
    yMax: 272 + 25 * scale + strokeHalf,
  };
  const armBox = getServiceAccessPolylineBounds({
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
  return [personBox, armBox, handBox];
}

function _getWheelchairBodyObstacles(
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
): StockObstacleBox[] {
  const rearRadius = 20 + strokes.defaultStroke / 2;
  const frontRadius = 5 + strokes.defaultStroke / 2;
  return [
    getServiceAccessPolylineBounds({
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
    getServiceAccessPolylineBounds({
      points: [
        { x: pose.participantX, y: pose.participantY - 45 },
        { x: pose.participantX, y: pose.participantY - 20 },
        { x: pose.leftFootX, y: pose.leftFootY },
      ],
      strokeWidth: strokes.emphasis,
      lineCap: "round",
    }),
    getServiceAccessPolylineBounds({
      points: [
        { x: pose.participantX, y: pose.participantY - 20 },
        { x: pose.rightFootX, y: pose.rightFootY },
      ],
      strokeWidth: strokes.emphasis,
      lineCap: "round",
    }),
  ];
}

function _getParticipantObstacles(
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
  const armBox = getServiceAccessPolylineBounds({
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
  return [headBox, ...bodyBoxes, armBox, handBox];
}

/**
 * Returns every stroked non-text obstacle box in `chosen-service-access` at
 * one sampled loop pose.
 */
export function getServiceAccessObstaclesForPose({
  input,
  theme,
  pose,
}: Readonly<PoseObstacleOptions>): StockObstacleBox[] {
  const strokes = _getStrokeMetrics(theme);
  const groundBox: StockObstacleBox = {
    xMin: 50,
    xMax: 860,
    yMin: 356 - strokes.defaultStroke / 2,
    yMax: 356 + strokes.defaultStroke / 2,
  };
  const routeBox = getServiceAccessPolylineBounds({
    points: [
      { x: 25, y: 440 },
      { x: pose.doorX - 170, y: 440 },
      { x: pose.doorX - 100, y: 356 },
      { x: pose.doorX - 42, y: pose.threshold },
      { x: pose.doorX + 42, y: pose.threshold },
    ],
    strokeWidth: strokes.hairline,
  });
  return [
    groundBox,
    routeBox,
    ..._getServiceEntranceObstacles(input, pose, strokes),
    ..._getStaffObstacles(pose, strokes),
    ..._getParticipantObstacles(input, pose, strokes),
  ];
}
