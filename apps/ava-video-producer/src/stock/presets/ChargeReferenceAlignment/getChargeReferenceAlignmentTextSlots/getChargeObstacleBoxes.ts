import {
  CHARGE_UNIT_HALF_STROKE,
  getChargeRulerPlacement,
  type ChargeFramePose,
} from "../ChargeReferenceAlignmentTextGeometry";
import { getComparisonFromInput } from "../getComparisonFromInput";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ChargeReferenceAlignment.schema";

/** Options selecting which charge alignment shapes act as pose obstacles. */
export type ChargePoseObstacleOptions = {
  input: Input;
  pose: ChargeFramePose;
  excludeInvoiceIndex?: number;
  excludeReferenceIndex?: number;
};

function _getNotchBoxes(y: number): StockObstacleBox[] {
  const half = CHARGE_UNIT_HALF_STROKE;
  return [
    { xMin: 582, xMax: 588 + half, yMin: y + 3 - half, yMax: y + 3 + half },
    {
      xMin: 588 - half,
      xMax: 588 + half,
      yMin: y + 3 - half,
      yMax: y + 11 + half,
    },
    { xMin: 582, xMax: 588 + half, yMin: y + 11 - half, yMax: y + 11 + half },
  ];
}

function _getWindowAndNotchBoxes(
  pose: Readonly<ChargeFramePose>,
  excludeInvoiceIndex?: number,
  excludeReferenceIndex?: number,
): StockObstacleBox[] {
  const half = CHARGE_UNIT_HALF_STROKE;
  return pose.rows.flatMap((row) => {
    const boxes: StockObstacleBox[] = [];
    if (row.index !== excludeInvoiceIndex) {
      boxes.push({
        xMin: 250 - half,
        xMax: 580 + half,
        yMin: row.y - 7 - half,
        yMax: row.y + 24 + half,
      });
    }
    if (row.index !== excludeReferenceIndex) {
      boxes.push({
        xMin: 600 - half,
        xMax: 930 + half,
        yMin: row.referenceY - 7 - half,
        yMax: row.referenceY + 24 + half,
      });
    }
    return row.isMatched ? boxes : [...boxes, ..._getNotchBoxes(row.y)];
  });
}

function _getRulerBoxes(
  input: Readonly<Input>,
  pose: Readonly<ChargeFramePose>,
): StockObstacleBox[] {
  const comparison = getComparisonFromInput(input);
  const half = CHARGE_UNIT_HALF_STROKE;
  const amounts = [comparison.billed, comparison.reference];
  return amounts.flatMap((total, index) => {
    const { x, y, width } = getChargeRulerPlacement(
      comparison.isMatched,
      index,
    );
    const barWidth =
      (total / comparison.domain) *
      width *
      (comparison.isMatched ? pose.rulerProgress : 1);
    const boxes: StockObstacleBox[] = [
      { xMin: x - half, xMax: x + half, yMin: y - 9, yMax: y + 19 + half },
      {
        xMin: x - half,
        xMax: x + width,
        yMin: y + 19 - half,
        yMax: y + 19 + half,
      },
    ];
    if (barWidth > 0) {
      boxes.push({ xMin: x, xMax: x + barWidth, yMin: y, yMax: y + 8 });
    }
    return boxes;
  });
}

function _getDifferenceBracketBoxes(
  input: Readonly<Input>,
  pose: Readonly<ChargeFramePose>,
): StockObstacleBox[] {
  const comparison = getComparisonFromInput(input);
  if (
    !comparison.isMatched ||
    !input.showDifference ||
    pose.frame < 71 ||
    pose.rulerProgress <= 0
  ) {
    return [];
  }
  const half = CHARGE_UNIT_HALF_STROKE;
  const referenceX =
    290 + (comparison.reference / comparison.domain) * 600 * pose.rulerProgress;
  const billedX =
    290 + (comparison.billed / comparison.domain) * 600 * pose.rulerProgress;
  return [
    {
      xMin: referenceX - half,
      xMax: referenceX + half,
      yMin: 490,
      yMax: 498 + half,
    },
    {
      xMin: billedX - half,
      xMax: billedX + half,
      yMin: 490,
      yMax: 498 + half,
    },
    {
      xMin: Math.min(referenceX, billedX) - half,
      xMax: Math.max(referenceX, billedX) + half,
      yMin: 498 - half,
      yMax: 498 + half,
    },
  ];
}

/** Collects all window, notch, ruler, and bracket obstacles for one pose. */
export function getChargeObstaclesForPose(
  options: Readonly<ChargePoseObstacleOptions>,
): StockObstacleBox[] {
  const { input, pose, excludeInvoiceIndex, excludeReferenceIndex } = options;
  return [
    ..._getWindowAndNotchBoxes(
      pose,
      excludeInvoiceIndex,
      excludeReferenceIndex,
    ),
    ..._getRulerBoxes(input, pose),
    ..._getDifferenceBracketBoxes(input, pose),
  ];
}
