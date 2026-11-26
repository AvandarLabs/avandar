import {
  FRACTION_UNIT_HALF_STROKE,
  getFractionDeskRange,
  type FractionFramePose,
  type FractionThemeMetrics,
} from "../FractionMaterialTranslationTextGeometry";
import {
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

function _getMaterialBoxes(
  material: Input["representations"][number]["material"],
  deskX: number,
  deskY: number,
  pose: Readonly<FractionFramePose>,
  metrics: Readonly<FractionThemeMetrics>,
): StockObstacleBox[] {
  if (material === "counters") {
    const radius = 8 + metrics.defaultHalf;
    const offsetY = _mix(pose.materialProgress, 36, 0);
    return [
      {
        xMin: deskX - 96 - radius,
        xMax: deskX + 96 + radius,
        yMin: deskY - offsetY - radius,
        yMax: deskY + offsetY + radius,
      },
    ];
  }
  const foldExtent =
    material === "folded-paper"
      ? Math.sin(pose.materialProgress * Math.PI) * 18 + metrics.hairlineHalf
      : 0;
  const halfY = Math.max(25 + FRACTION_UNIT_HALF_STROKE, 24 + foldExtent);
  return [
    {
      xMin: deskX - 97 - FRACTION_UNIT_HALF_STROKE,
      xMax: deskX + 97 + FRACTION_UNIT_HALF_STROKE,
      yMin: deskY - halfY,
      yMax: deskY + halfY,
    },
  ];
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

/** Returns world obstacle boxes for learners, hands, desks, and materials. */
export function getFractionObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<FractionFramePose>,
  metrics: Readonly<FractionThemeMetrics>,
): StockObstacleBox[] {
  const count = input.representations.length;
  return input.representations.flatMap((representation, index) => {
    const { initialX } = getFractionDeskRange(count, index);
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
    return [
      ...getFractionPersonBoxes(learnerX, 270, 64, metrics.personHalf),
      getFractionSegmentBox(
        { x: learnerX, y: 270 },
        handEnd,
        metrics.emphasisHalf,
      ),
      ..._getDeskSurfaceBoxes(deskX, pose.deskY, metrics.emphasisHalf),
      ..._getMaterialBoxes(
        representation.material,
        deskX,
        pose.deskY,
        pose,
        metrics,
      ),
    ];
  });
}
