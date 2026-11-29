import {
  getStrokeMiterJoinPolygon,
  getStrokeSegmentBox,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ServiceablePanelSwap.schema";
import type {
  ServicePanelFramePose,
  ServicePanelThemeMetrics,
} from "../ServiceablePanelSwapTextGeometry";

type ModuleForegroundOptions = {
  input: Input;
  pose: ServicePanelFramePose;
  metrics: ServicePanelThemeMetrics;
  moduleIndex: number | "replacement";
};

function _getElbowMiterBox(
  handX: number,
  handY: number,
  halfStroke: number,
): StockObstacleBox {
  const elbowPoint = { x: handX + 25, y: handY + 20 };
  const joinPolygon = getStrokeMiterJoinPolygon({
    previousPoint: { x: handX + 22, y: handY + 62 },
    vertexPoint: elbowPoint,
    nextPoint: { x: handX, y: handY },
    halfStroke,
    minimumLength: 0,
    minimumBisectorLength: 0,
    minimumSinHalfAngle: 0,
  });
  const tipPoint =
    joinPolygon && joinPolygon.length >= 4 ? joinPolygon[2] : elbowPoint;
  return {
    xMin: Math.min(elbowPoint.x, tipPoint.x),
    xMax: Math.max(elbowPoint.x, tipPoint.x),
    yMin: Math.min(elbowPoint.y, tipPoint.y),
    yMax: Math.max(elbowPoint.y, tipPoint.y),
  };
}

function _getPersonGlyphBoxes(
  personX: number,
  personY: number,
  personHalf: number,
): StockObstacleBox[] {
  return [
    {
      xMin: personX - 7 - personHalf,
      xMax: personX + 7 + personHalf,
      yMin: personY - 21 - personHalf,
      yMax: personY - 7 + personHalf,
    },
    {
      xMin: personX - personHalf,
      xMax: personX + personHalf,
      yMin: personY - 4 - personHalf,
      yMax: personY + 12 + personHalf,
    },
    {
      xMin: personX - 10 - personHalf,
      xMax: personX + 10 + personHalf,
      yMin: personY - personHalf,
      yMax: personY + 5 + personHalf,
    },
    {
      xMin: personX - 7 - personHalf,
      xMax: personX + 7 + personHalf,
      yMin: personY + 12 - personHalf,
      yMax: personY + 25 + personHalf,
    },
  ];
}

function _getWorkerBoxes(
  pose: Readonly<ServicePanelFramePose>,
  metrics: Readonly<ServicePanelThemeMetrics>,
): StockObstacleBox[] {
  const personX = pose.handX + 22;
  const personY = pose.handY + 62;
  const elbowPoint = { x: pose.handX + 25, y: pose.handY + 20 };
  const armHalf = metrics.emphasisHalf;
  return [
    ..._getPersonGlyphBoxes(personX, personY, metrics.personStrokeHalf),
    getStrokeSegmentBox({
      startPoint: { x: personX, y: personY },
      endPoint: elbowPoint,
      halfStroke: armHalf,
      minimumLength: 0,
      padDegenerateSegment: true,
    }),
    getStrokeSegmentBox({
      startPoint: elbowPoint,
      endPoint: { x: pose.handX, y: pose.handY },
      halfStroke: armHalf,
      minimumLength: 0,
      padDegenerateSegment: true,
    }),
    _getElbowMiterBox(pose.handX, pose.handY, armHalf),
    {
      xMin: pose.handX - 5,
      xMax: pose.handX + 5,
      yMin: pose.handY - 5,
      yMax: pose.handY + 5,
    },
  ];
}

function _getModuleBoxes(
  cardX: number,
  cardY: number,
  metrics: Readonly<ServicePanelThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf } = metrics;
  return [
    {
      xMin: cardX - defaultHalf,
      xMax: cardX + 136 + defaultHalf,
      yMin: cardY - defaultHalf,
      yMax: cardY + 128 + defaultHalf,
    },
    {
      xMin: cardX + 60 - emphasisHalf,
      xMax: cardX + 76 + emphasisHalf,
      yMin: cardY - 8 - emphasisHalf,
      yMax: cardY,
    },
  ];
}

function _getRetainedTrayBoxes(defaultHalf: number): StockObstacleBox[] {
  return [
    {
      xMin: 48 - defaultHalf,
      xMax: 48 + defaultHalf,
      yMin: 420,
      yMax: 558 + defaultHalf,
    },
    {
      xMin: 48 - defaultHalf,
      xMax: 208 + defaultHalf,
      yMin: 558 - defaultHalf,
      yMax: 558 + defaultHalf,
    },
    {
      xMin: 208 - defaultHalf,
      xMax: 208 + defaultHalf,
      yMin: 420,
      yMax: 558 + defaultHalf,
    },
  ];
}

function _getLatchBoxes(
  slotX: number,
  latchOpen: number,
  emphasisHalf: number,
): StockObstacleBox[] {
  const latchTop = 223 - 38 * latchOpen;
  return [
    {
      xMin: slotX - 8 - emphasisHalf,
      xMax: slotX - 8 + emphasisHalf,
      yMin: latchTop - emphasisHalf,
      yMax: 365,
    },
    {
      xMin: slotX - 8 - emphasisHalf,
      xMax: slotX + 144 + emphasisHalf,
      yMin: latchTop - emphasisHalf,
      yMax: latchTop + emphasisHalf,
    },
    {
      xMin: slotX + 144 - emphasisHalf,
      xMax: slotX + 144 + emphasisHalf,
      yMin: latchTop - emphasisHalf,
      yMax: 365,
    },
  ];
}

function _getEnclosureAndLatchBoxes(
  input: Readonly<Input>,
  pose: Readonly<ServicePanelFramePose>,
  metrics: Readonly<ServicePanelThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf } = metrics;
  const enclosureWidth = input.modules.length * 170 - 10;
  return [
    {
      xMin: 160 - emphasisHalf,
      xMax: 160 + enclosureWidth + emphasisHalf,
      yMin: 205 - emphasisHalf,
      yMax: 379 + emphasisHalf,
    },
    { xMin: pose.slotX + 68, xMax: pose.slotX + 74, yMin: 218, yMax: 248 },
    ..._getLatchBoxes(pose.slotX, pose.latchOpen, emphasisHalf),
    ...(input.showConnectorGuide
      ? [
          {
            xMin: pose.slotX + 70.5,
            xMax: pose.slotX + 71.5,
            yMin: 252,
            yMax: 400,
          },
        ]
      : []),
    ..._getRetainedTrayBoxes(defaultHalf),
  ];
}

/** Collects foreground graphic obstacles painted after captions at `pose`. */
export function getServiceCaptionObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<ServicePanelFramePose>,
  metrics: Readonly<ServicePanelThemeMetrics>,
): StockObstacleBox[] {
  const originalBoxes = input.modules.flatMap((_module, index) => {
    const cardX =
      index === pose.targetIndex ? pose.originalX : 180 + index * 170;
    const cardY = index === pose.targetIndex ? pose.originalY : 235;
    return _getModuleBoxes(cardX, cardY, metrics);
  });
  return [
    ..._getEnclosureAndLatchBoxes(input, pose, metrics),
    ...originalBoxes,
    ..._getModuleBoxes(pose.replacementX, pose.replacementY, metrics),
    ..._getWorkerBoxes(pose, metrics),
  ];
}

/** Collects foreground modules and worker boxes painted after one module. */
export function getServiceModuleForegroundObstacles(
  options: Readonly<ModuleForegroundOptions>,
): StockObstacleBox[] {
  const { input, pose, metrics, moduleIndex } = options;
  const workerBoxes = _getWorkerBoxes(pose, metrics);
  if (moduleIndex === "replacement") {
    return workerBoxes;
  }
  const laterModules = input.modules.flatMap((_module, index) => {
    if (index <= moduleIndex) {
      return [];
    }
    const cardX =
      index === pose.targetIndex ? pose.originalX : 180 + index * 170;
    const cardY = index === pose.targetIndex ? pose.originalY : 235;
    return _getModuleBoxes(cardX, cardY, metrics);
  });
  return [
    ...laterModules,
    ..._getModuleBoxes(pose.replacementX, pose.replacementY, metrics),
    ...workerBoxes,
  ];
}
