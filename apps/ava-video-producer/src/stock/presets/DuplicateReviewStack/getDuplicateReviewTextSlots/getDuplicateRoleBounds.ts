import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  BRACKET_TOP_OFFSET,
  DUPLICATE_CARD_HEIGHT,
  DUPLICATE_PAIR_CARD_WIDTH,
  DUPLICATE_STACK_CARD_WIDTH,
  getDuplicateCardSettledPose,
  ROLE_TICK_HEIGHT,
  STACK_GROUP_TOP_Y,
  type DuplicateCardSettledPose,
} from "../DuplicateReviewTextGeometry";
import {
  blendLinear,
  getDuplicateFoldAtFrame,
} from "./getDuplicateFoldAtFrame";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DuplicateReviewStack.schema";

const ROLE_REVEAL_FRAME = 91;
const FOLD_CUE = 70;
const FOLD_FRAMES = 30;

/** Inputs needed to bound one comparison-pair role caption across the fold. */
export type DuplicateRoleBoundsContext = {
  input: Input;
  group: Input["groups"][number];
  groupIndex: number;
  recordIndex: number;
  pose: DuplicateCardSettledPose;
  theme: ResolvedVideoTheme;
};

function _getRoleRevealShift(context: Readonly<DuplicateRoleBoundsContext>): {
  foldAtReveal: number;
  dxAtReveal: number;
  dyAtReveal: number;
} {
  const { groupIndex, recordIndex, pose, theme } = context;
  const foldAtReveal = getDuplicateFoldAtFrame(ROLE_REVEAL_FRAME, theme);
  const cardXAtReveal = blendLinear(
    foldAtReveal,
    44 + groupIndex * 456,
    pose.x,
  );
  const cardYAtReveal = blendLinear(
    foldAtReveal,
    STACK_GROUP_TOP_Y + recordIndex * 124,
    pose.y,
  );
  return {
    foldAtReveal,
    dxAtReveal: cardXAtReveal - pose.x,
    dyAtReveal: cardYAtReveal - pose.y,
  };
}

function _getSameGroupNeighborRight(
  context: Readonly<DuplicateRoleBoundsContext>,
  lines: ReturnType<typeof getStockSlotLineBounds>,
  foldAtReveal: number,
): number {
  const { group, recordIndex, pose } = context;
  if (recordIndex + 1 >= group.records.length) {
    return STOCK_TEXT_CANVAS.width;
  }
  const roleTopY =
    lines.length > 0
      ? Math.min(
          ...lines.map((line) => {
            return line.yMin;
          }),
        )
      : pose.y + pose.height + ROLE_TICK_HEIGHT;
  const neighborBottomY =
    pose.y + 124 * (1 - foldAtReveal) + DUPLICATE_CARD_HEIGHT + BOX_HALF_STROKE;
  if (neighborBottomY <= roleTopY) {
    return STOCK_TEXT_CANVAS.width;
  }
  return pose.x + 300 * foldAtReveal - BOX_HALF_STROKE;
}

function _overlapsTranslatedBox(
  lines: ReturnType<typeof getStockSlotLineBounds>,
  dx: number,
  dy: number,
  box: Readonly<{ left: number; right: number; top: number; bottom: number }>,
): boolean {
  return lines.some((line) => {
    return (
      line.xMax + dx > box.left &&
      line.xMin + dx < box.right &&
      line.yMax + dy > box.top &&
      line.yMin + dy < box.bottom
    );
  });
}

function _getGroupZeroCardBox(
  input: Readonly<Input>,
  firstGroup: Input["groups"][number],
  record: Input["groups"][number]["records"][number],
  recordIndex: number,
  fold: number,
  cardWidth: number,
): { left: number; right: number; top: number; bottom: number } {
  const otherPose = getDuplicateCardSettledPose({
    input,
    group: firstGroup,
    groupIndex: 0,
    record,
    recordIndex,
  });
  const otherX = blendLinear(fold, 44, otherPose.x);
  const otherY = blendLinear(
    fold,
    STACK_GROUP_TOP_Y + recordIndex * 124,
    otherPose.y,
  );
  return {
    left: otherX - BOX_HALF_STROKE,
    right: otherX + cardWidth + BOX_HALF_STROKE,
    top: otherY - BOX_HALF_STROKE,
    bottom: otherY + DUPLICATE_CARD_HEIGHT + BOX_HALF_STROKE,
  };
}

function _getCrossGroupFrameTop(
  context: Readonly<DuplicateRoleBoundsContext>,
  lines: ReturnType<typeof getStockSlotLineBounds>,
  frame: number,
): number {
  const { input, groupIndex, recordIndex, pose, theme } = context;
  const firstGroup = input.groups[0];
  const baseTop = pose.y + pose.height + ROLE_TICK_HEIGHT;
  if (firstGroup === undefined) {
    return baseTop;
  }
  const fold = getDuplicateFoldAtFrame(frame, theme);
  const selfDx = blendLinear(fold, 44 + groupIndex * 456, pose.x) - pose.x;
  const selfDy =
    blendLinear(fold, STACK_GROUP_TOP_Y + recordIndex * 124, pose.y) - pose.y;
  const cardWidth = blendLinear(
    fold,
    DUPLICATE_STACK_CARD_WIDTH,
    DUPLICATE_PAIR_CARD_WIDTH,
  );
  return firstGroup.records.reduce<number>(
    (maxTop, otherRecord, otherIndex) => {
      const box = _getGroupZeroCardBox(
        input,
        firstGroup,
        otherRecord,
        otherIndex,
        fold,
        cardWidth,
      );
      return _overlapsTranslatedBox(lines, selfDx, selfDy, box)
        ? Math.max(maxTop, box.bottom - selfDy)
        : maxTop;
    },
    baseTop,
  );
}

function _getCrossGroupOverlapTop(
  context: Readonly<DuplicateRoleBoundsContext>,
  lines: ReturnType<typeof getStockSlotLineBounds>,
  foldAtReveal: number,
): number {
  const { groupIndex, pose, theme } = context;
  const baseTop = pose.y + pose.height + ROLE_TICK_HEIGHT;
  if (groupIndex !== 1 || foldAtReveal >= 1 || lines.length === 0) {
    return baseTop;
  }
  const endFrame = Math.ceil(
    FOLD_CUE + FOLD_FRAMES / theme.semantic.motion.tempo,
  );
  const frameCount = Math.max(1, endFrame - ROLE_REVEAL_FRAME + 1);
  return Array.from({ length: frameCount }, (_unused, offset) => {
    return ROLE_REVEAL_FRAME + offset;
  }).reduce<number>((maxTop, frame) => {
    return Math.max(maxTop, _getCrossGroupFrameTop(context, lines, frame));
  }, baseTop);
}

/**
 * Returns settled-space bounds for a comparison-pair role caption, covering
 * frame-91 canvas edges, next-group brackets, and mid-fold neighbor cards.
 */
export function getDuplicateRoleBounds(
  context: Readonly<DuplicateRoleBoundsContext>,
  slot: WrappedTextSlot,
): StockTextRectangle {
  const { input, groupIndex, pose } = context;
  const { foldAtReveal, dxAtReveal, dyAtReveal } = _getRoleRevealShift(context);
  const lines = getStockSlotLineBounds(slot);
  const left = Math.max(STOCK_TEXT_CANVAS.x, -dxAtReveal);
  const right = Math.min(
    STOCK_TEXT_CANVAS.width,
    STOCK_TEXT_CANVAS.width - dxAtReveal,
    _getSameGroupNeighborRight(context, lines, foldAtReveal),
  );
  const top = _getCrossGroupOverlapTop(context, lines, foldAtReveal);
  const canvasBottom = STOCK_TEXT_CANVAS.height - Math.max(0, dyAtReveal);
  const settledBracketBottom =
    192 + (groupIndex + 1) * 240 - BRACKET_TOP_OFFSET - BOX_HALF_STROKE;
  const nextGroupYAtReveal = blendLinear(
    foldAtReveal,
    STACK_GROUP_TOP_Y,
    192 + (groupIndex + 1) * 240,
  );
  const revealBracketBottom =
    nextGroupYAtReveal - BRACKET_TOP_OFFSET - BOX_HALF_STROKE - dyAtReveal;
  const bottom =
    groupIndex + 1 < input.groups.length
      ? Math.min(canvasBottom, settledBracketBottom, revealBracketBottom)
      : canvasBottom;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}
