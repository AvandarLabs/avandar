import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  REUNION_UNIT_HALF_STROKE,
  VOLUNTARY_REUNION_ITEM,
  createReunionNeighbor,
  getReunionSlotDiagnostic,
  type ReunionFramePose,
  type ReunionMemberPose,
  type ReunionThemeMetrics,
} from "../VoluntaryFamilyReunionTextGeometry";
import { getReunionCardObstacles } from "./getReunionObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../VoluntaryFamilyReunion.schema";

function _getCardInnerRect(
  baseSlot: WrappedTextSlot,
  cardX: number,
  metrics: Readonly<ReunionThemeMetrics>,
): StockTextRectangle {
  const half = REUNION_UNIT_HALF_STROKE;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 220,
    height: 116,
    radius: metrics.cardRadius,
    stroke: half,
    top: 194,
  });
  return {
    x: cardX + half + inset,
    y: 194 + half,
    width: Math.max(0.01, 220 - (half + inset) * 2),
    height: Math.max(0.01, 116 - half * 2),
  };
}

function _buildCardDiagnostic(
  theme: ResolvedVideoTheme,
  groupIndex: number,
  isAcceptance: boolean,
) {
  return getReunionSlotDiagnostic({
    theme,
    boxNeighbor: createReunionNeighbor(
      `invitations.${groupIndex}.card`,
      "sketch.box",
    ),
    shapeNeighbor: isAcceptance
      ? createReunionNeighbor(`invitations.${groupIndex}.mark`, "sketch.shape")
      : undefined,
    motionKinds: isAcceptance ? ["travel"] : undefined,
    motionNeighbor: isAcceptance
      ? createReunionNeighbor("reunion.hand", "motion.travel.easing")
      : undefined,
  });
}

function _buildCardSlot(
  theme: ResolvedVideoTheme,
  timeline: readonly ReunionFramePose[],
  metrics: Readonly<ReunionThemeMetrics>,
  groupIndex: number,
  kind: "heading" | "acceptance",
  text: string,
): WrappedTextSlot {
  const cardX = groupIndex === 0 ? 60 : 680;
  const isAcceptance = kind === "acceptance";
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      VOLUNTARY_REUNION_ITEM,
      ["invitationLabels", kind],
      text,
      cardX + 14,
      isAcceptance ? 270 : 216,
      isAcceptance ? 168 : 192,
      12,
      3,
    ),
    slotId: `invitations.${groupIndex}.${kind}`,
  };
  const inner = _getCardInnerRect(baseSlot, cardX, metrics);
  const bands = getStockSlotLineBounds(baseSlot);
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: inner.x,
        top: inner.y,
        right: inner.x + inner.width,
        bottom: inner.y + inner.height,
      },
      obstacles: getReunionCardObstacles(
        timeline,
        groupIndex,
        isAcceptance,
        metrics,
        bands,
      ),
    }),
    ..._buildCardDiagnostic(theme, groupIndex, isAcceptance),
  };
}

function _getShiftedCanvasBounds(
  timeline: readonly ReunionFramePose[],
  globalIndex: number,
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const member = pose.members[globalIndex];
    const deltaX = member.x - member.finalX;
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, STOCK_TEXT_CANVAS);
}

function _buildMemberSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly ReunionFramePose[],
  outerObstacles: readonly StockObstacleBox[],
  member: Readonly<ReunionMemberPose>,
): WrappedTextSlot {
  const authored = input.groups[member.groupIndex].members[member.memberIndex];
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      VOLUNTARY_REUNION_ITEM,
      ["groups", member.groupIndex, "members", member.memberIndex, "label"],
      authored.label,
      member.finalX,
      444,
      82,
      12,
      5,
    ),
    anchor: "middle",
  };
  const canvas = _getShiftedCanvasBounds(timeline, member.globalIndex);
  const shiftedObstacles = timeline.flatMap((pose) => {
    const deltaX = pose.members[member.globalIndex].x - member.finalX;
    return outerObstacles.map((box) => {
      return {
        xMin: box.xMin - deltaX,
        xMax: box.xMax - deltaX,
        yMin: box.yMin,
        yMax: box.yMax,
      };
    });
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: canvas.x,
        top: canvas.y,
        right: canvas.x + canvas.width,
        bottom: canvas.y + canvas.height,
      },
      obstacles: shiftedObstacles,
    }),
  };
}

/** Declares heading and acceptance slots inside both invitation cards. */
export function getReunionInvitationSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly ReunionFramePose[],
  metrics: Readonly<ReunionThemeMetrics>,
): WrappedTextSlot[] {
  return [0, 1].flatMap((groupIndex) => {
    return [
      _buildCardSlot(
        theme,
        timeline,
        metrics,
        groupIndex,
        "heading",
        input.invitationLabels.heading,
      ),
      _buildCardSlot(
        theme,
        timeline,
        metrics,
        groupIndex,
        "acceptance",
        input.invitationLabels.acceptance,
      ),
    ];
  });
}

/** Declares moving member label slots when `showMemberLabels` is enabled. */
export function getReunionMemberSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly ReunionFramePose[],
  outerObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const firstPose = timeline[0];
  if (!input.showMemberLabels || !firstPose) {
    return [];
  }
  const diagnostic = getReunionSlotDiagnostic({
    theme,
    shapeNeighbor: createReunionNeighbor("meeting.structure", "sketch.shape"),
    motionKinds: ["travel"],
    motionNeighbor: createReunionNeighbor(
      "reunion.travel",
      "motion.travel.easing",
    ),
  });
  return firstPose.members.map((member) => {
    return {
      ..._buildMemberSlot(input, theme, timeline, outerObstacles, member),
      ...diagnostic,
    };
  });
}
