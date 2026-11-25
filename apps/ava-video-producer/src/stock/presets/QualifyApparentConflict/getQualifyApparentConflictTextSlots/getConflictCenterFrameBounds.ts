import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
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

function _getActiveStatementEntries(
  frame: ConflictFrameSnapshot,
  statements: Readonly<ConflictStatementBands>,
): Array<{
  visible: boolean;
  bands: readonly ConflictLineBand[];
  translateX: number;
}> {
  const [leftPose, rightPose] = frame.statements;
  return [
    {
      visible: leftPose.claimVisible,
      bands: statements.leftClaimBands,
      translateX: leftPose.translateX,
    },
    {
      visible: leftPose.contextVisible,
      bands: statements.leftContextBands,
      translateX: leftPose.translateX,
    },
    {
      visible: rightPose.claimVisible,
      bands: statements.rightClaimBands,
      translateX: rightPose.translateX,
    },
    {
      visible: rightPose.contextVisible,
      bands: statements.rightContextBands,
      translateX: rightPose.translateX,
    },
  ];
}

function _getFrameOpeningLimit(
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  defaultHalf: number,
  statements: Readonly<ConflictStatementBands>,
  currentLimit: number,
): number {
  const hitsDivider =
    frame.dividerVisible &&
    defaultHalf > 0 &&
    _overlaps(
      band.xMin,
      band.xMax,
      CONFLICT_CENTER_X - defaultHalf,
      CONFLICT_CENTER_X + defaultHalf,
    );
  const dividerLimit = hitsDivider
    ? Math.min(currentLimit, frame.dividerTop)
    : currentLimit;
  return _getActiveStatementEntries(frame, statements).reduce(
    (limit, entry) => {
      return entry.visible
        ? _getStatementTopLimit(band, entry.bands, entry.translateX, limit)
        : limit;
    },
    dividerLimit,
  );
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

/** Bounds the connector and qualifier slots below the stroked joining brace. */
export function getConflictConnectorBounds(
  slot: WrappedTextSlot,
  metrics: ConflictThemeMetrics,
): StockTextRectangle {
  const bands = getConflictVerticalBands(slot);
  const { defaultHalf } = metrics;
  const hitsBrace =
    defaultHalf > 0 &&
    bands.some((band) => {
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
