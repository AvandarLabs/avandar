import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../BatteryDispatchBalance.schema";
import type {
  BatteryFramePose,
  BatteryThemeMetrics,
} from "../BatteryDispatchBalanceTextGeometry";

const DISPATCH_BUTTON_BOX: StockObstacleBox = {
  xMin: 471,
  xMax: 489,
  yMin: 96,
  yMax: 114,
};

function _getOperatorPersonBox(
  metrics: Readonly<BatteryThemeMetrics>,
): StockObstacleBox {
  const scale = 32 / 48;
  const stroke = metrics.personStrokeHalf;
  return {
    xMin: 439 + (-10 - stroke) * scale,
    xMax: 439 + (19 + stroke) * scale,
    yMin: 106 + (-21 - stroke) * scale,
    yMax: 106 + (25 + stroke) * scale,
  };
}

function _getOperatorArmObstacles(
  pose: Readonly<BatteryFramePose>,
  metrics: Readonly<BatteryThemeMetrics>,
): StockObstacleBox[] {
  const stroke = metrics.personStrokeHalf;
  return [
    {
      xMin: Math.min(445, pose.handX) - stroke,
      xMax: Math.max(445, pose.handX) + stroke,
      yMin: Math.min(106, pose.handY) - stroke,
      yMax: Math.max(106, pose.handY) + stroke,
    },
    {
      xMin: pose.handX - 3,
      xMax: pose.handX + 3,
      yMin: pose.handY - 3,
      yMax: pose.handY + 3,
    },
  ];
}

function _getVerticalFlowObstacles(
  input: Readonly<Input>,
  metrics: Readonly<BatteryThemeMetrics>,
): StockObstacleBox[] {
  const chargeHalf = input.cycle.chargeInputKwh
    ? metrics.channelStrokeHalf
    : metrics.hairlineStrokeHalf;
  const deliveryHalf = input.cycle.deliveredKwh
    ? metrics.channelStrokeHalf
    : metrics.hairlineStrokeHalf;
  const lossHalf = metrics.lossStrokeHalf;
  return [
    { xMin: 400 - chargeHalf, xMax: 400 + chargeHalf, yMin: 165, yMax: 195 },
    {
      xMin: 400 - deliveryHalf,
      xMax: 400 + deliveryHalf,
      yMin: 365,
      yMax: 400,
    },
    ...(input.showLossChannels && input.cycle.chargeLossKwh > 0
      ? [{ xMin: 400, xMax: 470, yMin: 180 - lossHalf, yMax: 180 + lossHalf }]
      : []),
    ...(input.showLossChannels && input.cycle.dischargeLossKwh > 0
      ? [{ xMin: 400, xMax: 470, yMin: 380 - lossHalf, yMax: 380 + lossHalf }]
      : []),
  ];
}

function _getHorizontalFlowObstacles(
  input: Readonly<Input>,
  metrics: Readonly<BatteryThemeMetrics>,
): StockObstacleBox[] {
  const chargeHalf = input.cycle.chargeInputKwh
    ? metrics.channelStrokeHalf
    : metrics.hairlineStrokeHalf;
  const deliveryHalf = input.cycle.deliveredKwh
    ? metrics.channelStrokeHalf
    : metrics.hairlineStrokeHalf;
  const lossHalf = metrics.lossStrokeHalf;
  return [
    { xMin: 76, xMax: 398, yMin: 290 - chargeHalf, yMax: 290 + chargeHalf },
    {
      xMin: 562,
      xMax: 884,
      yMin: 290 - deliveryHalf,
      yMax: 290 + deliveryHalf,
    },
    ...(input.showLossChannels && input.cycle.chargeLossKwh > 0
      ? [
          {
            xMin: 280,
            xMax: 340 + lossHalf,
            yMin: 290 - lossHalf,
            yMax: 345 + lossHalf,
          },
        ]
      : []),
    ...(input.showLossChannels && input.cycle.dischargeLossKwh > 0
      ? [
          {
            xMin: 620 - lossHalf,
            xMax: 680,
            yMin: 290 - lossHalf,
            yMax: 345 + lossHalf,
          },
        ]
      : []),
  ];
}

/**
 * Collects operator, dispatch button, battery terminal, casing, charge,
 * delivery, and conditional loss-channel obstacle boxes across 180 frames.
 */
export function getBatteryObstacleBoxes(
  input: Readonly<Input>,
  timeline: readonly BatteryFramePose[],
  metrics: Readonly<BatteryThemeMetrics>,
): StockObstacleBox[] {
  const vertical = input.orientation === "vertical";
  const vx = vertical ? 320 : 398;
  const vy = vertical ? 195 : 220;
  const casingHalf = metrics.defaultStrokeHalf;
  const flowBoxes = vertical
    ? _getVerticalFlowObstacles(input, metrics)
    : _getHorizontalFlowObstacles(input, metrics);
  const handBoxes = timeline.flatMap((pose) => {
    return _getOperatorArmObstacles(pose, metrics);
  });
  return [
    _getOperatorPersonBox(metrics),
    DISPATCH_BUTTON_BOX,
    { xMin: vx + 58, xMax: vx + 106, yMin: vy - 8, yMax: vy },
    {
      xMin: vx - casingHalf,
      xMax: vx + 164 + casingHalf,
      yMin: vy - casingHalf,
      yMax: vy + 170 + casingHalf,
    },
    ...flowBoxes,
    ...handBoxes,
  ];
}
