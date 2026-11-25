import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ServiceablePanelSwap.schema";
import type {
  ServicePanelFramePose,
  ServicePanelThemeMetrics,
} from "../ServiceablePanelSwapTextGeometry";

type SegmentStrokeOptions = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  halfStroke: number;
};

type ModuleForegroundOptions = {
  input: Input;
  pose: ServicePanelFramePose;
  metrics: ServicePanelThemeMetrics;
  moduleIndex: number | "replacement";
};

function _getStrokedSegmentBox(
  options: Readonly<SegmentStrokeOptions>,
): StockObstacleBox {
  const { startX, startY, endX, endY, halfStroke } = options;
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const length = Math.hypot(deltaX, deltaY);
  const normalX = length > 0 ? (-deltaY / length) * halfStroke : halfStroke;
  const normalY = length > 0 ? (deltaX / length) * halfStroke : halfStroke;
  const offsetX = Math.abs(normalX);
  const offsetY = Math.abs(normalY);
  return {
    xMin: Math.min(startX, endX) - offsetX,
    xMax: Math.max(startX, endX) + offsetX,
    yMin: Math.min(startY, endY) - offsetY,
    yMax: Math.max(startY, endY) + offsetY,
  };
}

function _getElbowMiterBox(
  handX: number,
  handY: number,
  halfStroke: number,
): StockObstacleBox {
  const elbowX = handX + 25;
  const elbowY = handY + 20;
  const firstLength = Math.hypot(3, -42);
  const secondLength = Math.hypot(-25, -20);
  const firstNormalX = 42 / firstLength;
  const firstNormalY = 3 / firstLength;
  const secondNormalX = 20 / secondLength;
  const secondNormalY = -25 / secondLength;
  const dot =
    (-3 / firstLength) * (-25 / secondLength) +
    (42 / firstLength) * (-20 / secondLength);
  const miterRatio = Math.min(4, 1 / Math.sqrt((1 - dot) / 2));
  const bisectorX = firstNormalX + secondNormalX;
  const bisectorY = firstNormalY + secondNormalY;
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const tipX = elbowX + (bisectorX / bisectorLength) * halfStroke * miterRatio;
  const tipY = elbowY + (bisectorY / bisectorLength) * halfStroke * miterRatio;
  return {
    xMin: Math.min(elbowX, tipX),
    xMax: Math.max(elbowX, tipX),
    yMin: Math.min(elbowY, tipY),
    yMax: Math.max(elbowY, tipY),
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
  const armHalf = metrics.emphasisHalf;
  return [
    ..._getPersonGlyphBoxes(personX, personY, metrics.personStrokeHalf),
    _getStrokedSegmentBox({
      startX: personX,
      startY: personY,
      endX: pose.handX + 25,
      endY: pose.handY + 20,
      halfStroke: armHalf,
    }),
    _getStrokedSegmentBox({
      startX: pose.handX + 25,
      startY: pose.handY + 20,
      endX: pose.handX,
      endY: pose.handY,
      halfStroke: armHalf,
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
