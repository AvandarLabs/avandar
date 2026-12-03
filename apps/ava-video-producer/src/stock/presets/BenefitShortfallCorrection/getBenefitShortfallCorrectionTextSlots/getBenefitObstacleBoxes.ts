import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../BenefitShortfallCorrection.schema";
import type {
  BenefitFramePose,
  BenefitThemeMetrics,
  BenefitUnitPose,
} from "../BenefitShortfallCorrectionTextGeometry";

const SWATCH_INDICES = [0, 1, 2, 3] as const;
const SWATCH_STRIPE_LENGTH = Math.hypot(13, 12);

function _getCorrectionSwatchStripeBox(emphasisHalf: number): StockObstacleBox {
  const offsetX = (12 / SWATCH_STRIPE_LENGTH) * emphasisHalf;
  const offsetY = (13 / SWATCH_STRIPE_LENGTH) * emphasisHalf;
  return {
    xMin: 498 - offsetX,
    xMax: 511 + offsetX,
    yMin: 190 - offsetY,
    yMax: 202 + offsetY,
  };
}

function _getPersonObstacles(
  metrics: Readonly<BenefitThemeMetrics>,
): StockObstacleBox[] {
  const stroke = metrics.personStrokeHalf;
  return [
    {
      xMin: 240 - stroke,
      xMax: 260 + stroke,
      yMin: 139 - stroke,
      yMax: 185 + stroke,
    },
    {
      xMin: 730 - stroke,
      xMax: 759 + stroke,
      yMin: 139 - stroke,
      yMax: 185 + stroke,
    },
  ];
}

function _getGapPointerObstacles(
  payment: Input["payments"][number],
  y: number,
  heavyHalf: number,
): StockObstacleBox[] {
  if (payment.receivedUnits >= payment.statedUnits) {
    return [];
  }
  const targetX = 330 + payment.receivedUnits * 68;
  return [
    {
      xMin: 250,
      xMax: 280 + heavyHalf,
      yMin: 160 - heavyHalf,
      yMax: 160 + heavyHalf,
    },
    {
      xMin: 280 - heavyHalf,
      xMax: 280 + heavyHalf,
      yMin: 160 - heavyHalf,
      yMax: y - 26 + heavyHalf,
    },
    {
      xMin: 280 - heavyHalf,
      xMax: targetX + heavyHalf,
      yMin: y - 26 - heavyHalf,
      yMax: y - 26 + heavyHalf,
    },
    {
      xMin: targetX - heavyHalf,
      xMax: targetX + heavyHalf,
      yMin: y - 26 - heavyHalf,
      yMax: y + 24,
    },
  ];
}

function _getStaticPaymentObstacles(
  input: Readonly<Input>,
  metrics: Readonly<BenefitThemeMetrics>,
): StockObstacleBox[] {
  const swatches = SWATCH_INDICES.map((index) => {
    return {
      xMin: 47.5 + index * 224,
      xMax: 66.5 + index * 224,
      yMin: 186.5,
      yMax: 205.5,
    };
  });
  const paymentBoxes = input.payments.flatMap((payment, index) => {
    const y = 306 + index * 120;
    const slotCircles = Array.from(
      { length: payment.statedUnits },
      (_unused, unitIndex) => {
        const cx = 330 + unitIndex * 68;
        const cy = y + 24;
        return {
          xMin: cx - 23.5,
          xMax: cx + 23.5,
          yMin: cy - 23.5,
          yMax: cy + 23.5,
        };
      },
    );
    return [
      { xMin: 299.5, xMax: 868.5, yMin: y - 5.5, yMax: y + 61.5 },
      { xMin: 289.5, xMax: 830.5, yMin: y + 80.5, yMax: y + 104.5 },
      ...slotCircles,
      ..._getGapPointerObstacles(payment, y, metrics.heavyStrokeHalf),
    ];
  });
  return [
    ..._getPersonObstacles(metrics),
    ...swatches,
    _getCorrectionSwatchStripeBox(metrics.emphasisStrokeHalf),
    ...paymentBoxes,
  ];
}

function _getTokenObstacle(
  unit: Readonly<BenefitUnitPose>,
  emphasisHalf: number,
): StockObstacleBox {
  const stripeOffset = emphasisHalf / Math.SQRT2;
  return unit.isCorrection
    ? {
        xMin: Math.min(unit.x - 18, unit.x - 9 - stripeOffset),
        xMax: Math.max(unit.x + 18, unit.x + 11 + stripeOffset),
        yMin: Math.min(unit.tokenY - 18, unit.tokenY - 9 - stripeOffset),
        yMax: Math.max(unit.tokenY + 18, unit.tokenY + 12 + stripeOffset),
      }
    : {
        xMin: unit.x - 18,
        xMax: unit.x + 18,
        yMin: unit.tokenY - 18,
        yMax: unit.tokenY + 18,
      };
}

function _getUnitDynamicObstacles(
  unit: Readonly<BenefitUnitPose>,
  emphasisHalf: number,
): StockObstacleBox[] {
  if (!unit.isOriginal && !unit.isCorrection) {
    return [];
  }
  const tokenBox = _getTokenObstacle(unit, emphasisHalf);
  if (!unit.isHandling) {
    return [tokenBox];
  }
  const handY = unit.tokenY - 18;
  return [
    tokenBox,
    {
      xMin: 740,
      xMax: 950 + emphasisHalf,
      yMin: 160 - emphasisHalf,
      yMax: 160 + emphasisHalf,
    },
    {
      xMin: 950 - emphasisHalf,
      xMax: 950 + emphasisHalf,
      yMin: 160 - emphasisHalf,
      yMax: handY + emphasisHalf,
    },
    {
      xMin: unit.x,
      xMax: 950 + emphasisHalf,
      yMin: handY - emphasisHalf,
      yMax: handY + emphasisHalf,
    },
  ];
}

/**
 * Collects person glyphs, legend swatches, trays, envelopes, slot circles,
 * gap pointers, moving tokens, and correction hands across all 180 frames.
 */
export function getBenefitObstacleBoxes(
  input: Readonly<Input>,
  timeline: readonly BenefitFramePose[],
  metrics: Readonly<BenefitThemeMetrics>,
): StockObstacleBox[] {
  const dynamicBoxes = timeline.flatMap((pose) => {
    return pose.units.flatMap((unit) => {
      return _getUnitDynamicObstacles(unit, metrics.emphasisStrokeHalf);
    });
  });
  return [..._getStaticPaymentObstacles(input, metrics), ...dynamicBoxes];
}
