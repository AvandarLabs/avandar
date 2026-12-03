import { propEq } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  ALLOCATION_ITEM,
  createAllocationNeighbor,
  createAllocationRawSlot,
  getAllocationSlotDiagnostic,
  type AllocationFramePose,
} from "../PooledDonorAllocationTextGeometry";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { AllocationBuildContext } from "./getAllocationEnvelopeAndPoolSlots";

type TokenPoseClearanceOptions = {
  context: Readonly<AllocationBuildContext>;
  tokenIndex: number;
  baseEdges: Readonly<StockBoundsEdges>;
  paint: Readonly<StockObstacleBox> | undefined;
  includeSelfBadge: boolean;
};

function _getCircleChordEdges(
  paint: Readonly<StockObstacleBox> | undefined,
  innerRadius: number,
): StockBoundsEdges {
  const maxAbsY = paint
    ? Math.max(Math.abs(paint.yMin), Math.abs(paint.yMax))
    : 0;
  const chordHalf =
    maxAbsY >= innerRadius
      ? 0.01
      : Math.floor(Math.sqrt(innerRadius ** 2 - maxAbsY ** 2) * 64) / 64;
  return {
    left: -chordHalf,
    top: -innerRadius,
    right: chordHalf,
    bottom: innerRadius,
  };
}

function _getLaterTokenObstacles(
  pose: Readonly<AllocationFramePose>,
  tokenIndex: number,
  outerRadius: number,
): StockObstacleBox[] {
  const self = pose.tokens[tokenIndex];
  return pose.tokens.slice(tokenIndex + 1).flatMap((other) => {
    const deltaX = other.x - self.x;
    const deltaY = other.y - self.y;
    const circleBox: StockObstacleBox = {
      xMin: deltaX - outerRadius,
      xMax: deltaX + outerRadius,
      yMin: deltaY - outerRadius,
      yMax: deltaY + outerRadius,
    };
    const badgeBox: StockObstacleBox =
      other.earmarkedRequestId === undefined
        ? {
            xMin: deltaX - 4,
            xMax: deltaX + 4,
            yMin: deltaY + 9,
            yMax: deltaY + 17,
          }
        : {
            xMin: deltaX - 7,
            xMax: deltaX + 7,
            yMin: deltaY + 8,
            yMax: deltaY + 20,
          };
    return [circleBox, badgeBox];
  });
}

function _clearTokenSlotAcrossPoses(
  options: Readonly<TokenPoseClearanceOptions>,
): StockTextRectangle {
  const { context, tokenIndex, baseEdges, paint, includeSelfBadge } = options;
  const outerRadius = 17 + context.metrics.outlineHalf;
  const bands = paint ? [paint] : [];
  const baseRect: StockTextRectangle = {
    x: baseEdges.left,
    y: baseEdges.top,
    width: Math.max(0.01, baseEdges.right - baseEdges.left),
    height: Math.max(0.01, baseEdges.bottom - baseEdges.top),
  };
  return context.timeline.reduce<StockTextRectangle>((current, pose) => {
    const self = pose.tokens[tokenIndex];
    const selfBadge: StockObstacleBox[] = includeSelfBadge
      ? [
          self.earmarkedRequestId === undefined
            ? { xMin: -4, xMax: 4, yMin: 9, yMax: 17 }
            : { xMin: -7, xMax: 7, yMin: 8, yMax: 20 },
        ]
      : [];
    const cleared = getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: Math.max(baseEdges.left, STOCK_TEXT_CANVAS.x - self.x),
        top: Math.max(baseEdges.top, STOCK_TEXT_CANVAS.y - self.y),
        right: Math.min(baseEdges.right, STOCK_TEXT_CANVAS.width - self.x),
        bottom: Math.min(baseEdges.bottom, STOCK_TEXT_CANVAS.height - self.y),
      },
      obstacles: [
        ...selfBadge,
        ..._getLaterTokenObstacles(pose, tokenIndex, outerRadius),
      ],
    });
    return getIntersectedStockBounds(current, cleared);
  }, baseRect);
}

function _buildTokenMarkSlot(
  context: Readonly<AllocationBuildContext>,
  tokenIndex: number,
): SingleLineTextSlot {
  const { theme, timeline, metrics } = context;
  const token = timeline[0].tokens[tokenIndex];
  const baseSlot = getLiteralDataTextSlot({
    theme,
    item: ALLOCATION_ITEM,
    slotId: `tokens.${token.donorIndex}.${token.unitIndex}.mark`,
    fieldPath: ["contributions", token.donorIndex, "mark"],
    text: token.mark,
    x: -12,
    y: 3,
    width: 34,
    availableBounds: STOCK_TEXT_CANVAS,
  });
  const paint = getStockTextPaint(baseSlot);
  const circleEdges = _getCircleChordEdges(paint, 17 - metrics.outlineHalf);
  return {
    ...baseSlot,
    availableBounds: _clearTokenSlotAcrossPoses({
      context,
      tokenIndex,
      baseEdges: circleEdges,
      paint,
      includeSelfBadge: true,
    }),
    ...getAllocationSlotDiagnostic({
      theme,
      shapeNeighbor: createAllocationNeighbor(
        `tokens.${token.donorIndex}.${token.unitIndex}.outline`,
        "sketch.shape",
      ),
      motionNeighbor: createAllocationNeighbor(
        "allocation.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getTokenDiagnostic(
  theme: AllocationBuildContext["theme"],
  tokenId: string,
): ReturnType<typeof getAllocationSlotDiagnostic> {
  return getAllocationSlotDiagnostic({
    theme,
    shapeNeighbor: createAllocationNeighbor(
      `${tokenId}.outline`,
      "sketch.shape",
    ),
    motionNeighbor: createAllocationNeighbor(
      "allocation.motion",
      "motion.travel.easing",
    ),
  });
}

function _buildTokenOrdinalSlot(
  context: Readonly<AllocationBuildContext>,
  tokenIndex: number,
): SingleLineTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const token = timeline[0].tokens[tokenIndex];
  if (token.earmarkedRequestId === undefined) {
    return [];
  }
  const ordinal =
    input.requests.findIndex(propEq("id", token.earmarkedRequestId)) + 1;
  const tokenId = `tokens.${token.donorIndex}.${token.unitIndex}`;
  const baseSlot = createAllocationRawSlot({
    theme,
    slotId: `${tokenId}.ordinal`,
    fieldPath: [],
    roleName: "data",
    text: String(ordinal),
    x: 0,
    y: 17,
    width: 14,
    anchor: "middle",
    fontSize: metrics.ordinalFontSize,
    availableBounds: { x: -7, y: 8, width: 14, height: 9 },
  });
  return [
    {
      ...baseSlot,
      availableBounds: _clearTokenSlotAcrossPoses({
        context,
        tokenIndex,
        baseEdges: { left: -7, top: 8, right: 7, bottom: 17 },
        paint: getStockTextPaint(baseSlot),
        includeSelfBadge: false,
      }),
      ..._getTokenDiagnostic(theme, tokenId),
    },
  ];
}

/** Builds per-token literal mark and earmarked request ordinal slots. */
export function getAllocationTokenSlots(
  context: Readonly<AllocationBuildContext>,
): TextSlot[] {
  const firstPose = context.timeline[0];
  if (!firstPose) {
    return [];
  }
  return firstPose.tokens.flatMap((_token, tokenIndex) => {
    return [
      _buildTokenMarkSlot(context, tokenIndex),
      ..._buildTokenOrdinalSlot(context, tokenIndex),
    ];
  });
}
