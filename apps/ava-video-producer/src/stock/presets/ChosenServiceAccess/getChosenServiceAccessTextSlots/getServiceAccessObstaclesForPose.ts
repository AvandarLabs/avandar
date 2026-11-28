import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getServiceAccessXFromIndex,
  type ServiceAccessFramePose,
} from "../ChosenServiceAccessTextGeometry";
import {
  getServiceAccessParticipantObstacles,
  getServiceAccessStaffObstacles,
  type ServiceStrokeMetrics,
} from "./getServiceAccessActorObstacles";
import { getServiceAccessPolylineBounds } from "./getServiceAccessPolylineBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ChosenServiceAccess.schema";

type PoseObstacleOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  pose: Readonly<ServiceAccessFramePose>;
};

/** Categorized non-text obstacles at one pose for differential attribution. */
export type ServiceAccessPoseObstacles = Readonly<{
  boxObstacles: readonly StockObstacleBox[];
  staticShapeObstacles: readonly StockObstacleBox[];
  motionObstacles: readonly StockObstacleBox[];
  allObstacles: readonly StockObstacleBox[];
}>;

const DEFAULT_STROKE_HALF = 0.5;
const DEFAULT_STROKE_WIDTH = DEFAULT_STROKE_HALF * 2;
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
    return getServiceAccessPolylineBounds({
      points: [
        { x: x - 18, y: 184 },
        { x, y: 168 },
        { x: x + 18, y: 184 },
      ],
      strokeWidth: DEFAULT_STROKE_WIDTH,
    });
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

function _getBarrierObstacles(
  accessChange: Input["accessChange"],
  x: number,
  change: number,
  barrierStroke: number,
): StockObstacleBox[] {
  return accessChange === "unfold-ramp"
    ? getServiceAccessPolylineBounds({
        points: [
          { x: x - 42, y: 326 },
          { x: x - 42 - 58 * change, y: 246 + (356 - 246) * change },
        ],
        strokeWidth: barrierStroke,
      })
    : getServiceAccessPolylineBounds({
        points: [
          { x: x - 30 + change * 94, y: 356 },
          { x: x + 30 + change * 94, y: 356 },
          { x: x + 30 + change * 94, y: 318 },
          { x: x - 30 + change * 94, y: 318 },
        ],
        strokeWidth: barrierStroke,
        closed: true,
      });
}

function _getThresholdAndDoorObstacles(
  accessChange: Input["accessChange"],
  x: number,
  threshold: number,
  change: number,
  emphasisStroke: number,
): { staticShapes: StockObstacleBox[]; doorLeaf: StockObstacleBox[] } {
  const staticShapes =
    accessChange === "unfold-ramp"
      ? getServiceAccessPolylineBounds({
          points: [
            { x: x - 42, y: 356 },
            { x: x - 42, y: 326 },
            { x: x + 42, y: 326 },
          ],
          strokeWidth: emphasisStroke,
        })
      : [
          {
            xMin: x - 42,
            xMax: x + 42,
            yMin: 356 - emphasisStroke / 2,
            yMax: 356 + emphasisStroke / 2,
          },
        ];
  const doorLeaf = getServiceAccessPolylineBounds({
    points: [
      { x: x + 42, y: 214 },
      { x: x + 42 - 68 * (1 - change), y: 214 + change * 10 },
      { x: x + 42 - 68 * (1 - change), y: threshold },
      { x: x + 42, y: threshold },
    ],
    strokeWidth: DEFAULT_STROKE_WIDTH,
  });
  return { staticShapes, doorLeaf };
}

function _getOneEntranceObstacles(
  input: Readonly<Input>,
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
  index: number,
): ServiceAccessPoseObstacles {
  const service = input.services[index];
  const x = getServiceAccessXFromIndex(index, input.services.length);
  const isChosen = index === pose.chosenIndex;
  const change = isChosen ? pose.change : 0;
  const doorBox: StockObstacleBox = {
    xMin: x - 68 - DEFAULT_STROKE_HALF,
    xMax: x + 68 + DEFAULT_STROKE_HALF,
    yMin: 194 - DEFAULT_STROKE_HALF,
    yMax: pose.threshold + 14 + DEFAULT_STROKE_HALF,
  };
  const barrierBoxes = _getBarrierObstacles(
    input.accessChange,
    x,
    change,
    strokes.barrier,
  );
  const { staticShapes, doorLeaf } = _getThresholdAndDoorObstacles(
    input.accessChange,
    x,
    pose.threshold,
    change,
    strokes.emphasis,
  );
  const symbolBoxes = _getSymbolObstacles(service.symbol, x);
  const staticShapeObstacles = [
    ...symbolBoxes,
    ...staticShapes,
    ...(isChosen ? [] : [...doorLeaf, ...barrierBoxes]),
  ];
  const motionObstacles = isChosen ? [...doorLeaf, ...barrierBoxes] : [];
  return {
    boxObstacles: [doorBox],
    staticShapeObstacles,
    motionObstacles,
    allObstacles: [doorBox, ...staticShapeObstacles, ...motionObstacles],
  };
}

function _getGroundAndRouteObstacles(
  pose: Readonly<ServiceAccessFramePose>,
  strokes: ServiceStrokeMetrics,
): StockObstacleBox[] {
  const groundBox: StockObstacleBox = {
    xMin: 50,
    xMax: 860,
    yMin: 356 - strokes.defaultStroke / 2,
    yMax: 356 + strokes.defaultStroke / 2,
  };
  const routeBoxes = getServiceAccessPolylineBounds({
    points: [
      { x: 25, y: 440 },
      { x: pose.doorX - 170, y: 440 },
      { x: pose.doorX - 100, y: 356 },
      { x: pose.doorX - 42, y: pose.threshold },
      { x: pose.doorX + 42, y: pose.threshold },
    ],
    strokeWidth: strokes.hairline,
  });
  return [groundBox, ...routeBoxes];
}

/**
 * Returns categorized stroked non-text obstacle boxes for
 * `chosen-service-access` at one sampled loop pose.
 */
export function getServiceAccessObstaclesForPose({
  input,
  theme,
  pose,
}: Readonly<PoseObstacleOptions>): ServiceAccessPoseObstacles {
  const strokes = _getStrokeMetrics(theme);
  const entrances = input.services.map((_service, index) => {
    return _getOneEntranceObstacles(input, pose, strokes, index);
  });
  const staff = getServiceAccessStaffObstacles(pose, strokes);
  const boxObstacles = entrances.flatMap((entry) => {
    return entry.boxObstacles;
  });
  const staticShapeObstacles = [
    ..._getGroundAndRouteObstacles(pose, strokes),
    ...entrances.flatMap((entry) => {
      return entry.staticShapeObstacles;
    }),
    ...staff.staticShapes,
  ];
  const motionObstacles = [
    ...entrances.flatMap((entry) => {
      return entry.motionObstacles;
    }),
    ...staff.motionShapes,
    ...getServiceAccessParticipantObstacles(input, pose, strokes),
  ];
  return {
    boxObstacles,
    staticShapeObstacles,
    motionObstacles,
    allObstacles: [
      ...boxObstacles,
      ...staticShapeObstacles,
      ...motionObstacles,
    ],
  };
}
