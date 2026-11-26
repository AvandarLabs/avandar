import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../AquiferAllocationBalance.schema";
import type {
  AquiferFramePose,
  AquiferThemeMetrics,
} from "../AquiferAllocationBalanceTextGeometry";

type AquiferKeyBadge = Readonly<{
  slotId: string;
  cx: number;
  cy: number;
}>;

type AquiferSlotObstacleOptions = {
  input: Input;
  timeline: readonly AquiferFramePose[];
  metrics: Readonly<AquiferThemeMetrics>;
  excludeRequestBox?: boolean;
  excludeBadgeSlotId?: string;
};

const REQUEST_BOUNDARY_BOX: StockObstacleBox = {
  xMin: 31.5,
  xMax: 242.5,
  yMin: 319.5,
  yMax: 398.5,
};

function _getPersonObstacle(
  metrics: Readonly<AquiferThemeMetrics>,
): StockObstacleBox {
  const scale = 34 / 48;
  const stroke = metrics.personStrokeHalf;
  return {
    xMin: 180 + (-10 - stroke) * scale,
    xMax: 180 + (19 + stroke) * scale,
    yMin: 181 + (-21 - stroke) * scale,
    yMax: 181 + (25 + stroke) * scale,
  };
}

function _getFlowPathObstacles(
  input: Readonly<Input>,
  metrics: Readonly<AquiferThemeMetrics>,
): StockObstacleBox[] {
  const activeHalf = Math.max(
    metrics.flowStrokeHalf,
    metrics.hairlineStrokeHalf,
  );
  const rechargeHalf = input.flows.rechargeM3
    ? activeHalf
    : metrics.hairlineStrokeHalf;
  const approvedHalf = input.flows.approvedWithdrawalM3
    ? activeHalf
    : metrics.hairlineStrokeHalf;
  const naturalHalf = input.flows.naturalOutflowM3
    ? activeHalf
    : metrics.hairlineStrokeHalf;
  return [
    {
      xMin: 110,
      xMax: 300,
      yMin: 260 - rechargeHalf,
      yMax: 260 + rechargeHalf,
    },
    {
      xMin: 620 - approvedHalf,
      xMax: 620 + approvedHalf,
      yMin: 220 - approvedHalf,
      yMax: 310,
    },
    {
      xMin: 620 - approvedHalf,
      xMax: 850,
      yMin: 220 - approvedHalf,
      yMax: 220 + approvedHalf,
    },
    {
      xMin: 700,
      xMax: 850,
      yMin: 330 - naturalHalf,
      yMax: 330 + naturalHalf,
    },
  ];
}

function _getUnallocatedBarObstacles(
  input: Readonly<Input>,
): StockObstacleBox[] {
  if (!input.showUnallocatedRequest) {
    return [];
  }
  const { requestedWithdrawalM3, approvedWithdrawalM3 } = input.flows;
  const share = requestedWithdrawalM3
    ? (requestedWithdrawalM3 - approvedWithdrawalM3) / requestedWithdrawalM3
    : 0;
  return [
    {
      xMin: 34.5,
      xMax: 35.5 + 204 * share,
      yMin: 400.5,
      yMax: 410.5,
    },
  ];
}

function _getAquiferKeyBadges(input: Readonly<Input>): AquiferKeyBadge[] {
  return [
    { slotId: "flowKeys.recharge", cx: 92, cy: 260 },
    { slotId: "flowKeys.approved", cx: 868, cy: 220 },
    { slotId: "flowKeys.natural", cx: 868, cy: 330 },
    ...(input.showUnallocatedRequest
      ? [{ slotId: "flowKeys.unallocated", cx: 18, cy: 405.5 }]
      : []),
    { slotId: "budget.recharge.key", cx: 274, cy: 484 },
    { slotId: "budget.natural.key", cx: 506, cy: 484 },
    { slotId: "budget.approved.key", cx: 738, cy: 484 },
    ...(input.showUnallocatedRequest
      ? [{ slotId: "budget.unallocated.key", cx: 506, cy: 559 }]
      : []),
  ];
}

function _getBadgeObstacles(
  input: Readonly<Input>,
  metrics: Readonly<AquiferThemeMetrics>,
  excludeBadgeSlotId?: string,
): StockObstacleBox[] {
  const badgeRadius = 10 + metrics.hairlineStrokeHalf;
  return _getAquiferKeyBadges(input)
    .filter((badge) => {
      return badge.slotId !== excludeBadgeSlotId;
    })
    .map((badge) => {
      return {
        xMin: badge.cx - badgeRadius,
        xMax: badge.cx + badgeRadius,
        yMin: badge.cy - badgeRadius,
        yMax: badge.cy + badgeRadius,
      };
    });
}

function _getAquiferPlannerObstaclesForPose(
  pose: Readonly<AquiferFramePose>,
  metrics: Readonly<AquiferThemeMetrics>,
): StockObstacleBox[] {
  const handStroke = metrics.personStrokeHalf;
  return [
    {
      xMin: pose.knobX - 7,
      xMax: pose.knobX + 7,
      yMin: 178,
      yMax: 192,
    },
    {
      xMin: Math.min(187, pose.handX) - handStroke,
      xMax: Math.max(187, pose.handX) + handStroke,
      yMin: 182 - handStroke,
      yMax: 185 + handStroke,
    },
    {
      xMin: pose.handX - 3,
      xMax: pose.handX + 3,
      yMin: 182,
      yMax: 188,
    },
  ];
}

/**
 * Collects reservoir, flow, track, planner, request-box, unallocated-bar, and
 * ownership-badge obstacles excluding any badge owned by `excludeBadgeSlotId`.
 */
export function getAquiferObstacleBoxes(
  options: Readonly<AquiferSlotObstacleOptions>,
): StockObstacleBox[] {
  const { input, timeline, metrics, excludeRequestBox, excludeBadgeSlotId } =
    options;
  const reservoirBox: StockObstacleBox = {
    xMin: 280 - metrics.defaultStrokeHalf,
    xMax: 720 + metrics.defaultStrokeHalf,
    // Analytical peak of Q 380 202 480 222 at t=0.5 is y=212.
    yMin: 212 - metrics.defaultStrokeHalf,
    yMax: 397 + metrics.defaultStrokeHalf,
  };
  const trackBox: StockObstacleBox = {
    xMin: 220,
    xMax: 320,
    yMin: 185 - metrics.emphasisStrokeHalf,
    yMax: 185 + metrics.emphasisStrokeHalf,
  };
  const plannerDynamic = timeline.flatMap((pose) => {
    return _getAquiferPlannerObstaclesForPose(pose, metrics);
  });
  return [
    _getPersonObstacle(metrics),
    trackBox,
    reservoirBox,
    ..._getFlowPathObstacles(input, metrics),
    ...(excludeRequestBox ? [] : [REQUEST_BOUNDARY_BOX]),
    ..._getUnallocatedBarObstacles(input),
    ..._getBadgeObstacles(input, metrics, excludeBadgeSlotId),
    ...plannerDynamic,
  ];
}
