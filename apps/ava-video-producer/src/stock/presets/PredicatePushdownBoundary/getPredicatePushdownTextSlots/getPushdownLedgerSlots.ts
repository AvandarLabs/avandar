import {
  getMotionEasingProgressFromTheme,
  getMotionRampEndFrameFromTheme,
} from "../../../primitives/getMotionEasingProgressFromTheme";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_X,
  createPushdownNeighbor,
  getMatchingPushdownRows,
  getPushdownSlotDiagnostic,
  PUSHDOWN_ITEM,
  ROW_CARD_HEIGHT,
  ROW_FIRST_Y,
  type PushdownThemeMetrics,
} from "../PredicatePushdownBoundaryTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PredicatePushdownBoundary.schema";

type LedgerColumnSpec = Readonly<{
  kind: "source" | "excluded" | "transferred";
  labelField: "source" | "retained" | "transferred";
  count: number;
  x: number;
  width: number;
  bounds: StockTextRectangle;
  hasTravelMotion: boolean;
}>;

function _getTransferredRowBottomAtArrival(
  input: Readonly<Input>,
  matches: Input["rows"],
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): number {
  if (matches.length === 0) {
    return STOCK_TEXT_CANVAS.y;
  }
  const settleEnd = getMotionRampEndFrameFromTheme({
    theme,
    startFrame: 124,
    authoredFrames: 15,
  });
  const lastFrame = Math.max(139, settleEnd);
  const frames = Array.from(
    { length: lastFrame - 139 + 1 },
    (_unused, index) => {
      return 139 + index;
    },
  );
  return frames.reduce((maxBottom, frame) => {
    const settle = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 124,
      authoredFrames: 15,
    });
    return matches.reduce((innerBottom, row, matchIndex) => {
      const sourceIndex = input.rows.indexOf(row);
      const centerY =
        ROW_FIRST_Y +
        (sourceIndex + (matchIndex - sourceIndex) * settle) * ROW_CARD_HEIGHT;
      return Math.max(innerBottom, centerY + 14 + metrics.rowHalf);
    }, maxBottom);
  }, STOCK_TEXT_CANVAS.y);
}

function _buildLedgerColumnSlots(
  input: Readonly<Input>,
  spec: LedgerColumnSpec,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const diagnostic = getPushdownSlotDiagnostic({
    theme,
    boxNeighbor: createPushdownNeighbor("rows.stack", "sketch.box"),
    shapeNeighbor: createPushdownNeighbor("transfer.boundary", "sketch.shape"),
    motionNeighbor: spec.hasTravelMotion
      ? createPushdownNeighbor("transferRows.settle", "motion.travel.easing")
      : undefined,
  });
  const labelBase = getStockLabelSlot(
    theme,
    PUSHDOWN_ITEM,
    ["labels", spec.labelField],
    input.labels[spec.labelField],
    spec.x,
    506,
    spec.width,
    12,
    3,
  );
  const totalBase = getStockLabelSlot(
    theme,
    PUSHDOWN_ITEM,
    ["metric", "rowUnit"],
    `${spec.count} ${input.metric.rowUnit}`,
    spec.x,
    558,
    spec.width,
    12,
    3,
  );
  const bases = [
    { ...labelBase, slotId: `ledger.${spec.kind}.label` },
    ...(input.showTotals
      ? [{ ...totalBase, slotId: `ledger.${spec.kind}.total` }]
      : []),
  ];
  return bases.map((slot) => {
    return { ...slot, availableBounds: spec.bounds, ...diagnostic };
  });
}

function _getLedgerSideBounds(
  top: number,
  left: number,
  right: number,
): StockTextRectangle {
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
  };
}

function _buildLedgerBounds(
  input: Readonly<Input>,
  matches: Input["rows"],
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): { left: StockTextRectangle; right: StockTextRectangle } {
  const sourceBottom =
    ROW_FIRST_Y - 18 + input.rows.length * ROW_CARD_HEIGHT + metrics.rowHalf;
  const transferBottom = _getTransferredRowBottomAtArrival(
    input,
    matches,
    theme,
    metrics,
  );
  return {
    left: _getLedgerSideBounds(
      sourceBottom,
      0,
      BOUNDARY_X - metrics.boundaryHalf,
    ),
    right: _getLedgerSideBounds(
      transferBottom,
      BOUNDARY_X + metrics.boundaryHalf,
      STOCK_TEXT_CANVAS.width,
    ),
  };
}

function _buildLedgerColumnSpecs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): LedgerColumnSpec[] {
  const matches = getMatchingPushdownRows(input);
  const { left, right } = _buildLedgerBounds(input, matches, theme, metrics);
  return [
    {
      kind: "source",
      labelField: "source",
      count: input.rows.length,
      x: 48,
      width: 200,
      bounds: left,
      hasTravelMotion: false,
    },
    {
      kind: "excluded",
      labelField: "retained",
      count: input.rows.length - matches.length,
      x: 268,
      width: 200,
      bounds: left,
      hasTravelMotion: false,
    },
    {
      kind: "transferred",
      labelField: "transferred",
      count: matches.length,
      x: 564,
      width: 348,
      bounds: right,
      hasTravelMotion: true,
    },
  ];
}

/**
 * Declares source, excluded, and transferred accounting ledger slots for
 * `getPredicatePushdownTextSlots`.
 */
export function getPushdownLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): WrappedTextSlot[] {
  return _buildLedgerColumnSpecs(input, theme, metrics).flatMap((spec) => {
    return _buildLedgerColumnSlots(input, spec, theme);
  });
}
