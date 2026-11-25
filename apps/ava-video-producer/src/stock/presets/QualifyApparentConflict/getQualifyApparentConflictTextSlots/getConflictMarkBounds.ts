import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  CONFLICT_BRACE_BAR_Y,
  CONFLICT_BRACE_LEFT_X,
  CONFLICT_BRACE_RIGHT_X,
  CONFLICT_BRACE_TIP_Y,
  CONFLICT_CENTER_X,
  CONFLICT_RULE_HALF_SPAN,
  CONFLICT_RULE_Y,
  createConflictBounds,
  doConflictIntervalsOverlap,
  getConflictVerticalBands,
  type ConflictFrameSnapshot,
  type ConflictLineBand,
  type ConflictThemeMetrics,
} from "../QualifyApparentConflictTextGeometry";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ConflictStatementBands } from "./getConflictCenterFrameBounds";

type MarkEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

function _getStatementHorizontalLimit(
  band: ConflictLineBand,
  statementBands: readonly ConflictLineBand[],
  translateX: number,
  side: "left" | "right",
  currentLimit: number,
): number {
  return statementBands.reduce((limit, statementBand) => {
    if (
      !doConflictIntervalsOverlap(
        band.yMin,
        band.yMax,
        statementBand.yMin,
        statementBand.yMax,
      )
    ) {
      return limit;
    }
    return side === "left"
      ? Math.max(limit, translateX + statementBand.xMax)
      : Math.min(limit, translateX + statementBand.xMin);
  }, currentLimit);
}

function _getSideHorizontalLimit(
  band: ConflictLineBand,
  pose: ConflictFrameSnapshot["statements"][number],
  claimBands: readonly ConflictLineBand[],
  contextBands: readonly ConflictLineBand[],
  side: "left" | "right",
  initial: number,
): number {
  const afterClaim = pose.claimVisible
    ? _getStatementHorizontalLimit(
        band,
        claimBands,
        pose.translateX,
        side,
        initial,
      )
    : initial;
  return pose.contextVisible
    ? _getStatementHorizontalLimit(
        band,
        contextBands,
        pose.translateX,
        side,
        afterClaim,
      )
    : afterClaim;
}

function _getMarkBraceTopLimit(
  band: ConflictLineBand,
  defaultHalf: number,
): number {
  const hitsLeftTip = doConflictIntervalsOverlap(
    band.xMin,
    band.xMax,
    CONFLICT_BRACE_LEFT_X - defaultHalf,
    CONFLICT_BRACE_LEFT_X + defaultHalf,
  );
  const hitsRightTip = doConflictIntervalsOverlap(
    band.xMin,
    band.xMax,
    CONFLICT_BRACE_RIGHT_X - defaultHalf,
    CONFLICT_BRACE_RIGHT_X + defaultHalf,
  );
  return (
    (hitsLeftTip || hitsRightTip
      ? CONFLICT_BRACE_TIP_Y
      : CONFLICT_BRACE_BAR_Y) - defaultHalf
  );
}

function _getMarkBottomLimit(
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  defaultHalf: number,
  currentBottom: number,
): number {
  if (defaultHalf <= 0) {
    return currentBottom;
  }
  const afterBrace =
    frame.resolutionVisible &&
    doConflictIntervalsOverlap(
      band.xMin,
      band.xMax,
      CONFLICT_BRACE_LEFT_X - defaultHalf,
      CONFLICT_BRACE_RIGHT_X + defaultHalf,
    )
      ? Math.min(currentBottom, _getMarkBraceTopLimit(band, defaultHalf))
      : currentBottom;
  const hitsRule = frame.statements.some((pose) => {
    return (
      (pose.claimVisible || pose.contextVisible) &&
      doConflictIntervalsOverlap(
        band.xMin,
        band.xMax,
        pose.translateX - CONFLICT_RULE_HALF_SPAN,
        pose.translateX + CONFLICT_RULE_HALF_SPAN,
      )
    );
  });
  return hitsRule
    ? Math.min(afterBrace, CONFLICT_RULE_Y - defaultHalf)
    : afterBrace;
}

function _doesMarkHitDivider(
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  defaultHalf: number,
): boolean {
  return (
    frame.dividerVisible &&
    defaultHalf > 0 &&
    doConflictIntervalsOverlap(
      band.xMin,
      band.xMax,
      CONFLICT_CENTER_X - defaultHalf,
      CONFLICT_CENTER_X + defaultHalf,
    ) &&
    doConflictIntervalsOverlap(
      band.yMin,
      band.yMax,
      frame.dividerTop,
      frame.dividerBottom,
    )
  );
}

function _getFrameMarkEdges(
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  defaultHalf: number,
  statements: Readonly<ConflictStatementBands>,
  current: MarkEdges,
): MarkEdges {
  const left = _getSideHorizontalLimit(
    band,
    frame.statements[0],
    statements.leftClaimBands,
    statements.leftContextBands,
    "left",
    current.left,
  );
  const statementRight = _getSideHorizontalLimit(
    band,
    frame.statements[1],
    statements.rightClaimBands,
    statements.rightContextBands,
    "right",
    current.right,
  );
  const hitsDivider = _doesMarkHitDivider(band, frame, defaultHalf);
  return {
    left,
    top: current.top,
    right: hitsDivider
      ? Math.min(statementRight, CONFLICT_CENTER_X - defaultHalf)
      : statementRight,
    bottom: _getMarkBottomLimit(band, frame, defaultHalf, current.bottom),
  };
}

/**
 * Bounds the question mark against moving statements, the central vertical
 * divider, horizontal statement rules, and the joining brace.
 */
export function getConflictMarkBounds(
  slot: SingleLineTextSlot,
  timeline: readonly ConflictFrameSnapshot[],
  metrics: Readonly<ConflictThemeMetrics>,
  statements: Readonly<ConflictStatementBands>,
): StockTextRectangle {
  const bands = getConflictVerticalBands(slot);
  const edges = timeline.reduce<MarkEdges>(
    (current, frame) => {
      if (!frame.markVisible) {
        return current;
      }
      return bands.reduce<MarkEdges>((updated, band) => {
        return _getFrameMarkEdges(
          band,
          frame,
          metrics.defaultHalf,
          statements,
          updated,
        );
      }, current);
    },
    {
      left: 0,
      top: 0,
      right: STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.height,
    },
  );
  return createConflictBounds(edges);
}
