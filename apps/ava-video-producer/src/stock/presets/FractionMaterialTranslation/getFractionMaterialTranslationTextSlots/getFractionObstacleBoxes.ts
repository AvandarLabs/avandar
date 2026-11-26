import {
  FRACTION_UNIT_HALF_STROKE,
  getFractionDeskRange,
  type FractionFramePose,
  type FractionThemeMetrics,
} from "../FractionMaterialTranslationTextGeometry";
import {
  getFractionClosedPolygonBoxes,
  getFractionPersonBoxes,
  getFractionSegmentBox,
} from "./fractionShapeHelpers";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../FractionMaterialTranslation.schema";

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getHandContact(
  input: Readonly<Input>,
  material: Input["representations"][number]["material"],
  initialX: number,
  materialProgress: number,
): { x: number; y: number } {
  const firstCenter = -96 + 96 / input.fraction.denominator;
  const x =
    material === "folded-paper"
      ? initialX - 96
      : initialX +
        (material === "counters"
          ? _mix(materialProgress, -82, firstCenter)
          : firstCenter);
  const y =
    material === "folded-paper"
      ? 306
      : material === "counters"
        ? 330 + _mix(materialProgress, -36, 0) - 8
        : 352 - 44 * materialProgress;
  return { x, y };
}

function _getCounterBoxes(
  denominator: number,
  deskX: number,
  deskY: number,
  materialProgress: number,
  defaultHalf: number,
): StockObstacleBox[] {
  const radius = 8 + defaultHalf;
  const cellWidth = 192 / denominator;
  return Array.from({ length: denominator }, (_unused, unitIndex) => {
    const targetX = -96 + (unitIndex + 0.5) * cellWidth;
    const cx =
      deskX + _mix(materialProgress, -82 + (unitIndex % 4) * 54, targetX);
    const cy = deskY + _mix(materialProgress, unitIndex < 4 ? -36 : 36, 0);
    return {
      xMin: cx - radius,
      xMax: cx + radius,
      yMin: cy - radius,
      yMax: cy + radius,
    };
  });
}

function _getFoldedPaperBoxes(
  denominator: number,
  deskX: number,
  deskY: number,
  materialProgress: number,
  hairlineHalf: number,
): StockObstacleBox[] {
  const frameBox: StockObstacleBox = {
    xMin: deskX - 97 - FRACTION_UNIT_HALF_STROKE,
    xMax: deskX + 97 + FRACTION_UNIT_HALF_STROKE,
    yMin: deskY - 25 - FRACTION_UNIT_HALF_STROKE,
    yMax: deskY + 25 + FRACTION_UNIT_HALF_STROKE,
  };
  const cellWidth = 192 / denominator;
  const amplitude = Math.sin(materialProgress * Math.PI) * 18;
  const partBoxes = Array.from(
    { length: denominator },
    (_unused, unitIndex) => {
      const leftX = deskX - 96 + unitIndex * cellWidth;
      const rightX = leftX + cellWidth;
      const fold = amplitude * (unitIndex % 2 === 0 ? -1 : 1);
      return getFractionClosedPolygonBoxes(
        [
          { x: leftX, y: deskY - 24 },
          { x: rightX, y: deskY - 24 + fold },
          { x: rightX, y: deskY + 24 + fold },
          { x: leftX, y: deskY + 24 },
        ],
        hairlineHalf,
      );
    },
  ).flat();
  return [frameBox, ...partBoxes];
}

function _getMaterialBoxes(
  input: Readonly<Input>,
  material: Input["representations"][number]["material"],
  deskX: number,
  deskY: number,
  pose: Readonly<FractionFramePose>,
  metrics: Readonly<FractionThemeMetrics>,
): StockObstacleBox[] {
  if (material === "counters") {
    return _getCounterBoxes(
      input.fraction.denominator,
      deskX,
      deskY,
      pose.materialProgress,
      metrics.defaultHalf,
    );
  }
  if (material === "folded-paper") {
    return _getFoldedPaperBoxes(
      input.fraction.denominator,
      deskX,
      deskY,
      pose.materialProgress,
      metrics.hairlineHalf,
    );
  }
  return [
    {
      xMin: deskX - 95 - FRACTION_UNIT_HALF_STROKE,
      xMax: deskX + 95 + FRACTION_UNIT_HALF_STROKE,
      yMin: deskY - 24 - FRACTION_UNIT_HALF_STROKE,
      yMax: deskY + 24 + FRACTION_UNIT_HALF_STROKE,
    },
  ];
}

function _getPartTickBoxes(
  fraction: Input["fraction"],
  deskX: number,
  deskY: number,
  hairlineHalf: number,
): StockObstacleBox[] {
  return Array.from({ length: fraction.numerator }, (_unused, part) => {
    const tickX = deskX - 96 + ((part + 0.5) * 192) / fraction.denominator;
    return {
      xMin: tickX - hairlineHalf,
      xMax: tickX + hairlineHalf,
      yMin: deskY + 30,
      yMax: deskY + 46,
    };
  });
}

function _getDeskSurfaceBoxes(
  deskX: number,
  deskY: number,
  emphasisHalf: number,
): StockObstacleBox[] {
  return [
    {
      xMin: deskX - 108,
      xMax: deskX + 108,
      yMin: deskY + 58 - emphasisHalf,
      yMax: deskY + 58 + emphasisHalf,
    },
    {
      xMin: deskX - 98 - emphasisHalf,
      xMax: deskX - 98 + emphasisHalf,
      yMin: deskY + 58,
      yMax: deskY + 79,
    },
    {
      xMin: deskX + 98 - emphasisHalf,
      xMax: deskX + 98 + emphasisHalf,
      yMin: deskY + 58,
      yMax: deskY + 79,
    },
  ];
}

function _getRepresentationObstacles(
  input: Readonly<Input>,
  representation: Input["representations"][number],
  index: number,
  pose: Readonly<FractionFramePose>,
  metrics: Readonly<FractionThemeMetrics>,
): StockObstacleBox[] {
  const { initialX } = getFractionDeskRange(
    input.representations.length,
    index,
  );
  const learnerX = initialX - 60;
  const contact = _getHandContact(
    input,
    representation.material,
    initialX,
    pose.materialProgress,
  );
  const handEnd = {
    x: _mix(pose.handReach, learnerX + 18, contact.x),
    y: _mix(pose.handReach, 282, contact.y),
  };
  const deskX = pose.deskXs[index];
  const tickBoxes = pose.showTicks
    ? _getPartTickBoxes(input.fraction, deskX, pose.deskY, metrics.hairlineHalf)
    : [];
  return [
    ...getFractionPersonBoxes(learnerX, 270, 64, metrics.personHalf),
    getFractionSegmentBox(
      { x: learnerX, y: 270 },
      handEnd,
      metrics.emphasisHalf,
    ),
    ..._getDeskSurfaceBoxes(deskX, pose.deskY, metrics.emphasisHalf),
    ..._getMaterialBoxes(
      input,
      representation.material,
      deskX,
      pose.deskY,
      pose,
      metrics,
    ),
    ...tickBoxes,
  ];
}

/** Returns world obstacle boxes for learners, hands, desks, and materials. */
export function getFractionObstacleBoxes(
  input: Readonly<Input>,
  pose: Readonly<FractionFramePose>,
  metrics: Readonly<FractionThemeMetrics>,
): StockObstacleBox[] {
  return input.representations.flatMap((representation, index) => {
    return _getRepresentationObstacles(
      input,
      representation,
      index,
      pose,
      metrics,
    );
  });
}
