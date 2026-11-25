import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  CONFLICT_BRACE_BAR_Y,
  CONFLICT_BRACE_LEFT_X,
  CONFLICT_BRACE_RIGHT_X,
  CONFLICT_CENTER_X,
  createConflictBounds,
  getConflictJoiningBraceBottom,
  getConflictVerticalBands,
  type ConflictFrameSnapshot,
  type ConflictLineBand,
  type ConflictThemeMetrics,
} from "../QualifyApparentConflictTextGeometry";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Separated claim and context ink bands for both animated statements. */
export type ConflictStatementBands = {
  leftClaimBands: readonly ConflictLineBand[];
  leftContextBands: readonly ConflictLineBand[];
  rightClaimBands: readonly ConflictLineBand[];
  rightContextBands: readonly ConflictLineBand[];
};

function _overlaps(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return endA > startB && startA < endB;
}

function _getStatementTopLimit(
  band: ConflictLineBand,
  statementBands: readonly ConflictLineBand[],
  translateX: number,
  currentLimit: number,
): number {
  return statementBands.reduce((limit, statementBand) => {
    const minX = translateX + statementBand.xMin;
    const maxX = translateX + statementBand.xMax;
    return _overlaps(band.xMin, band.xMax, minX, maxX)
      ? Math.min(limit, statementBand.yMin)
      : limit;
  }, currentLimit);
}

function _getStatementHorizontalLimit(
  band: ConflictLineBand,
  statementBands: readonly ConflictLineBand[],
  translateX: number,
  side: "left" | "right",
  currentLimit: number,
): number {
  return statementBands.reduce((limit, statementBand) => {
    if (
      !_overlaps(band.yMin, band.yMax, statementBand.yMin, statementBand.yMax)
    ) {
      return limit;
    }
    return side === "left"
      ? Math.max(limit, translateX + statementBand.xMax)
      : Math.min(limit, translateX + statementBand.xMin);
  }, currentLimit);
}

function _getFrameOpeningLimit(
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  defaultHalf: number,
  statements: Readonly<ConflictStatementBands>,
  currentLimit: number,
): number {
  const dividerLimit =
    frame.dividerVisible &&
    _overlaps(
      band.xMin,
      band.xMax,
      CONFLICT_CENTER_X - defaultHalf,
      CONFLICT_CENTER_X + defaultHalf,
    )
      ? Math.min(currentLimit, frame.dividerTop)
      : currentLimit;
  const activeBands = [
    {
      visible: frame.statements[0].claimVisible,
      bands: statements.leftClaimBands,
      translateX: frame.statements[0].translateX,
    },
    {
      visible: frame.statements[0].contextVisible,
      bands: statements.leftContextBands,
      translateX: frame.statements[0].translateX,
    },
    {
      visible: frame.statements[1].claimVisible,
      bands: statements.rightClaimBands,
      translateX: frame.statements[1].translateX,
    },
    {
      visible: frame.statements[1].contextVisible,
      bands: statements.rightContextBands,
      translateX: frame.statements[1].translateX,
    },
  ];
  return activeBands.reduce((limit, entry) => {
    return entry.visible
      ? _getStatementTopLimit(band, entry.bands, entry.translateX, limit)
      : limit;
  }, dividerLimit);
}

/** Bounds the opening question label against the divider and moving claims. */
export function getConflictOpeningBounds(
  slot: WrappedTextSlot,
  timeline: readonly ConflictFrameSnapshot[],
  metrics: ConflictThemeMetrics,
  statements: Readonly<ConflictStatementBands>,
): StockTextRectangle {
  const bands = getConflictVerticalBands(slot);
  const bottom = timeline.reduce<number>((currentBottom, frame) => {
    if (!frame.openingVisible) {
      return currentBottom;
    }
    return bands.reduce<number>((updatedBottom, band) => {
      return _getFrameOpeningLimit(
        band,
        frame,
        metrics.defaultHalf,
        statements,
        updatedBottom,
      );
    }, currentBottom);
  }, STOCK_TEXT_CANVAS.height);
  return createConflictBounds({
    left: 0,
    top: 0,
    right: STOCK_TEXT_CANVAS.width,
    bottom,
  });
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

function _getFrameMarkEdges(
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  defaultHalf: number,
  statements: Readonly<ConflictStatementBands>,
  current: { left: number; top: number; right: number; bottom: number },
): { left: number; top: number; right: number; bottom: number } {
  const left = _getSideHorizontalLimit(
    band,
    frame.statements[0],
    statements.leftClaimBands,
    statements.leftContextBands,
    "left",
    current.left,
  );
  const right = _getSideHorizontalLimit(
    band,
    frame.statements[1],
    statements.rightClaimBands,
    statements.rightContextBands,
    "right",
    current.right,
  );
  const hitsBrace =
    frame.resolutionVisible &&
    _overlaps(
      band.xMin,
      band.xMax,
      CONFLICT_BRACE_LEFT_X - defaultHalf,
      CONFLICT_BRACE_RIGHT_X + defaultHalf,
    );
  return {
    left,
    top: current.top,
    right,
    bottom: hitsBrace
      ? Math.min(current.bottom, CONFLICT_BRACE_BAR_Y - defaultHalf)
      : current.bottom,
  };
}

/** Bounds the question mark against moving statements and the brace. */
export function getConflictMarkBounds(
  slot: SingleLineTextSlot,
  timeline: readonly ConflictFrameSnapshot[],
  metrics: ConflictThemeMetrics,
  statements: Readonly<ConflictStatementBands>,
): StockTextRectangle {
  const bands = getConflictVerticalBands(slot);
  const edges = timeline.reduce<{
    left: number;
    top: number;
    right: number;
    bottom: number;
  }>(
    (current, frame) => {
      if (!frame.markVisible) {
        return current;
      }
      return bands.reduce<{
        left: number;
        top: number;
        right: number;
        bottom: number;
      }>((updated, band) => {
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

/** Bounds the connector and qualifier slots below the stroked joining brace. */
export function getConflictConnectorBounds(
  slot: WrappedTextSlot,
  metrics: ConflictThemeMetrics,
): StockTextRectangle {
  const bands = getConflictVerticalBands(slot);
  const { defaultHalf } = metrics;
  const hitsBrace = bands.some((band) => {
    return _overlaps(
      band.xMin,
      band.xMax,
      CONFLICT_BRACE_LEFT_X - defaultHalf,
      CONFLICT_BRACE_RIGHT_X + defaultHalf,
    );
  });
  return createConflictBounds({
    left: 0,
    top: hitsBrace ? getConflictJoiningBraceBottom(defaultHalf) : 0,
    right: STOCK_TEXT_CANVAS.width,
    bottom: STOCK_TEXT_CANVAS.height,
  });
}
