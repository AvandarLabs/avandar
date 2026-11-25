import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SharedJigPreparation.schema";
import type {
  JigFramePose,
  JigThemeMetrics,
} from "../SharedJigPreparationTextGeometry";

type SegmentOptions = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  halfStroke: number;
  roundCap?: boolean;
};

type TwoSegmentArmOptions = {
  startX: number;
  startY: number;
  cornerX: number;
  cornerY: number;
  endX: number;
  endY: number;
  halfStroke: number;
};

type PersonGlyphOptions = {
  centerX: number;
  centerY: number;
  scale: number;
  strokeHalf: number;
  hasWorkerBadge: boolean;
};

function _getStrokedSegmentBox(
  options: Readonly<SegmentOptions>,
): StockObstacleBox {
  const { startX, startY, endX, endY, halfStroke, roundCap = false } = options;
  if (roundCap) {
    return {
      xMin: Math.min(startX, endX) - halfStroke,
      xMax: Math.max(startX, endX) + halfStroke,
      yMin: Math.min(startY, endY) - halfStroke,
      yMax: Math.max(startY, endY) + halfStroke,
    };
  }
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const length = Math.hypot(deltaX, deltaY);
  const offsetX =
    length > 0 ? Math.abs((-deltaY / length) * halfStroke) : halfStroke;
  const offsetY =
    length > 0 ? Math.abs((deltaX / length) * halfStroke) : halfStroke;
  return {
    xMin: Math.min(startX, endX) - offsetX,
    xMax: Math.max(startX, endX) + offsetX,
    yMin: Math.min(startY, endY) - offsetY,
    yMax: Math.max(startY, endY) + offsetY,
  };
}

function _getCornerMiterBox(
  options: Readonly<TwoSegmentArmOptions>,
): StockObstacleBox {
  const { startX, startY, cornerX, cornerY, endX, endY, halfStroke } = options;
  const firstLength = Math.hypot(cornerX - startX, cornerY - startY);
  const secondLength = Math.hypot(endX - cornerX, endY - cornerY);
  if (firstLength === 0 || secondLength === 0) {
    return {
      xMin: cornerX - halfStroke,
      xMax: cornerX + halfStroke,
      yMin: cornerY - halfStroke,
      yMax: cornerY + halfStroke,
    };
  }
  const ux1 = (startX - cornerX) / firstLength;
  const uy1 = (startY - cornerY) / firstLength;
  const ux2 = (endX - cornerX) / secondLength;
  const uy2 = (endY - cornerY) / secondLength;
  const dot = Math.max(-1, Math.min(1, ux1 * ux2 + uy1 * uy2));
  const halfSine = Math.sqrt(Math.max(1e-6, (1 - dot) / 2));
  const miterLength = halfStroke * Math.min(4, 1 / halfSine);
  return {
    xMin: cornerX - miterLength,
    xMax: cornerX + miterLength,
    yMin: cornerY - miterLength,
    yMax: cornerY + miterLength,
  };
}

function _getTwoSegmentArmBoxes(
  options: Readonly<TwoSegmentArmOptions>,
): StockObstacleBox[] {
  const { startX, startY, cornerX, cornerY, endX, endY, halfStroke } = options;
  return [
    _getStrokedSegmentBox({
      startX,
      startY,
      endX: cornerX,
      endY: cornerY,
      halfStroke,
    }),
    _getStrokedSegmentBox({
      startX: cornerX,
      startY: cornerY,
      endX,
      endY,
      halfStroke,
    }),
    _getCornerMiterBox(options),
  ];
}

function _getPersonBoxes(
  options: Readonly<PersonGlyphOptions>,
): StockObstacleBox[] {
  const { centerX, centerY, scale, strokeHalf, hasWorkerBadge } = options;
  return [
    {
      xMin: centerX - 7 * scale - strokeHalf,
      xMax: centerX + 7 * scale + strokeHalf,
      yMin: centerY - 21 * scale - strokeHalf,
      yMax: centerY - 7 * scale + strokeHalf,
    },
    {
      xMin: centerX - 10 * scale - strokeHalf,
      xMax: centerX + 10 * scale + strokeHalf,
      yMin: centerY - 4 * scale - strokeHalf,
      yMax: centerY + 25 * scale + strokeHalf,
    },
    ...(hasWorkerBadge
      ? [
          {
            xMin: centerX + 9 * scale - strokeHalf,
            xMax: centerX + 19 * scale + strokeHalf,
            yMin: centerY + 5 * scale - strokeHalf,
            yMax: centerY + 16 * scale + strokeHalf,
          },
        ]
      : []),
  ];
}

function _getGuideAndCarryBoxes(
  input: Readonly<Input>,
  pose: Readonly<JigFramePose>,
  metrics: Readonly<JigThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf } = metrics;
  const { guideX, guideY, formed } = pose;
  const cornerMark =
    input.guide.pattern === "corner-mark"
      ? [
          {
            xMin: guideX - emphasisHalf,
            xMax: guideX + 22 * formed + emphasisHalf,
            yMin: guideY - emphasisHalf,
            yMax: guideY + 22 * formed + emphasisHalf,
          },
        ]
      : [];
  return [
    {
      xMin: guideX - defaultHalf,
      xMax: guideX + 100 + defaultHalf,
      yMin: guideY - defaultHalf,
      yMax: guideY + 64 + defaultHalf,
    },
    ...cornerMark,
    ..._getTwoSegmentArmBoxes({
      startX: guideX,
      startY: 440,
      cornerX: guideX - 20,
      cornerY: 430,
      endX: guideX,
      endY: 382,
      halfStroke: emphasisHalf,
    }),
    { xMin: guideX - 5, xMax: guideX + 5, yMin: 377, yMax: 387 },
  ];
}

function _getMarkingHandBoxes(
  input: Readonly<Input>,
  pose: Readonly<JigFramePose>,
  emphasisHalf: number,
): StockObstacleBox[] {
  if (pose.activeIndex < 0) {
    return [];
  }
  const stationX = pose.centers[pose.activeIndex];
  if (pose.guideX !== stationX - 50) {
    return [];
  }
  const isCorner = input.guide.pattern === "corner-mark";
  const handX = pose.guideX + (isCorner ? 11 : 70);
  const handY = pose.guideY + (isCorner ? 11 : 32);
  return [
    ..._getTwoSegmentArmBoxes({
      startX: stationX + 10,
      startY: 280,
      cornerX: stationX + 30,
      cornerY: 310,
      endX: handX,
      endY: handY,
      halfStroke: emphasisHalf,
    }),
    _getStrokedSegmentBox({
      startX: isCorner ? handX - 10 : handX + 10,
      startY: isCorner ? handY - 10 : handY - 18,
      endX: isCorner ? pose.guideX + 22 : handX,
      endY: isCorner ? pose.guideY + 22 : handY,
      halfStroke: emphasisHalf,
      roundCap: true,
    }),
    { xMin: handX - 5, xMax: handX + 5, yMin: handY - 5, yMax: handY + 5 },
  ];
}

function _getMakingToolBoxes(
  pose: Readonly<JigFramePose>,
  metrics: Readonly<JigThemeMetrics>,
): StockObstacleBox[] {
  if (pose.frame >= 49) {
    return [];
  }
  const { emphasisHalf, heavyHalf } = metrics;
  return [
    ..._getTwoSegmentArmBoxes({
      startX: 80,
      startY: 440,
      cornerX: 40,
      cornerY: 315,
      endX: pose.toolX,
      endY: pose.toolY - 30,
      halfStroke: emphasisHalf,
    }),
    {
      xMin: pose.toolX - heavyHalf,
      xMax: pose.toolX + heavyHalf,
      yMin: pose.toolY - 30,
      yMax: pose.toolY,
    },
    {
      xMin: pose.toolX - 5,
      xMax: pose.toolX + 5,
      yMin: pose.toolY - 35,
      yMax: pose.toolY - 25,
    },
  ];
}

function _getStationBoxes(
  input: Readonly<Input>,
  pose: Readonly<JigFramePose>,
  stationPersonHalf: number,
): StockObstacleBox[] {
  return pose.centers.flatMap((centerX) => {
    return [
      ..._getPersonBoxes({
        centerX,
        centerY: 275,
        scale: 1,
        strokeHalf: stationPersonHalf,
        hasWorkerBadge: false,
      }),
      {
        xMin: centerX - 70.5,
        xMax: centerX + 70.5,
        yMin: 329.5,
        yMax: 442.5,
      },
      ...(input.showAlignmentGuides
        ? [
            {
              xMin: centerX - 58.5,
              xMax: centerX + 58.5,
              yMin: 341.5,
              yMax: 422.5,
            },
          ]
        : []),
    ];
  });
}

/** Collects every graphic obstacle painted at `pose`. */
export function getJigObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<JigFramePose>,
  metrics: Readonly<JigThemeMetrics>,
): StockObstacleBox[] {
  return [
    ..._getStationBoxes(input, pose, metrics.stationPersonHalf),
    ..._getPersonBoxes({
      centerX: pose.guideX,
      centerY: 440,
      scale: 32 / 48,
      strokeHalf: metrics.makerPersonHalf,
      hasWorkerBadge: true,
    }),
    ..._getGuideAndCarryBoxes(input, pose, metrics),
    ..._getMarkingHandBoxes(input, pose, metrics.emphasisHalf),
    ..._getMakingToolBoxes(pose, metrics),
  ];
}
