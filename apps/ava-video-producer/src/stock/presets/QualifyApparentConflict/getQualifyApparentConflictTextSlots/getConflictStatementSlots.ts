import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CONFLICT_ITEM,
  createConflictNeighbor,
  getConflictSlotDiagnostic,
  getConflictVerticalBands,
  type ConflictFrameSnapshot,
  type ConflictLineBand,
  type ConflictThemeMetrics,
} from "../QualifyApparentConflictTextGeometry";
import { getConflictStatementFrameBounds } from "./getConflictStatementFrameBounds";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../QualifyApparentConflict.schema";

function _createRawStatementPair(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: 0 | 1,
): [WrappedTextSlot, WrappedTextSlot] {
  const statement = input.statements[index];
  const contextY = input.contextPlacement === "above" ? 145 : 340;
  return [
    {
      ...getStockLabelSlot(
        theme,
        CONFLICT_ITEM,
        ["statements", index, "claim"],
        statement.claim,
        0,
        230,
        360,
        20,
        4,
      ),
      anchor: "middle",
    },
    {
      ...getStockLabelSlot(
        theme,
        CONFLICT_ITEM,
        ["statements", index, "context"],
        statement.context,
        0,
        contextY,
        360,
        16,
        3,
      ),
      anchor: "middle",
    },
  ];
}

type StatementPairOptions = {
  index: 0 | 1;
  pair: readonly [WrappedTextSlot, WrappedTextSlot];
  partnerClaimBands: readonly ConflictLineBand[];
  partnerContextBands: readonly ConflictLineBand[];
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: ConflictThemeMetrics;
  timeline: readonly ConflictFrameSnapshot[];
  markPaint: ConflictLineBand | undefined;
  markLegacyIdentity: TextSlotIdentity | undefined;
  openingBands: readonly ConflictLineBand[];
  connectorBands: readonly ConflictLineBand[];
};

function _getStatementDiagnosticAndLegacy(
  index: 0 | 1,
  theme: ResolvedVideoTheme,
  markLegacyIdentity: TextSlotIdentity | undefined,
):
  | Pick<
      WrappedTextSlot,
      | "unsupportedGeometry"
      | "unsupportedGeometryField"
      | "unsupportedNeighbors"
    >
  | undefined {
  const diagnostic = getConflictSlotDiagnostic({
    theme,
    shapeNeighbor: createConflictNeighbor(
      `statements.${index}.rule`,
      "sketch.shape",
    ),
    motionKinds: ["travel", "reveal"],
    motionNeighbor: createConflictNeighbor(
      `statements.${index}.split`,
      "motion.travel.easing",
    ),
  });
  if (diagnostic) {
    return diagnostic;
  }
  return markLegacyIdentity
    ? {
        unsupportedGeometry: "legacy-neighbor" as const,
        unsupportedNeighbors: [markLegacyIdentity],
      }
    : undefined;
}

function _createBoundedStatementPair(
  options: Readonly<StatementPairOptions>,
): TextSlot[] {
  const { index, pair, input, theme, markLegacyIdentity } = options;
  const [claim, context] = pair;
  const status = _getStatementDiagnosticAndLegacy(
    index,
    theme,
    markLegacyIdentity,
  );
  const shared = { ...options, placement: input.contextPlacement };
  const boundedClaim: WrappedTextSlot = {
    ...claim,
    availableBounds: getConflictStatementFrameBounds(claim, {
      ...shared,
      isContext: false,
    }),
    ...status,
  };
  const boundedContext: WrappedTextSlot = {
    ...context,
    availableBounds: getConflictStatementFrameBounds(context, {
      ...shared,
      isContext: true,
    }),
    ...status,
  };
  const relations =
    input.contextPlacement === "above"
      ? [
          { slotId: boundedContext.slotId, below: [boundedClaim.slotId] },
          { slotId: boundedClaim.slotId, above: [boundedContext.slotId] },
        ]
      : [
          { slotId: boundedClaim.slotId, below: [boundedContext.slotId] },
          { slotId: boundedContext.slotId, above: [boundedClaim.slotId] },
        ];
  return [...withStockTextClearance([boundedClaim, boundedContext], relations)];
}

type ConflictStatementSlotsOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<ConflictThemeMetrics>;
  timeline: readonly ConflictFrameSnapshot[];
  markPaint: ConflictLineBand | undefined;
  markLegacyIdentity: TextSlotIdentity | undefined;
  openingBands: readonly ConflictLineBand[];
  connectorBands: readonly ConflictLineBand[];
};

/**
 * Declares and bounds all four statement claim and context slots across every
 * visible arrival and split pose for `getQualifyApparentConflictTextSlots`.
 */
export function getConflictStatementSlots(
  options: Readonly<ConflictStatementSlotsOptions>,
): TextSlot[] {
  const leftPair = _createRawStatementPair(options.input, options.theme, 0);
  const rightPair = _createRawStatementPair(options.input, options.theme, 1);
  return [
    ..._createBoundedStatementPair({
      ...options,
      index: 0,
      pair: leftPair,
      partnerClaimBands: getConflictVerticalBands(rightPair[0]),
      partnerContextBands: getConflictVerticalBands(rightPair[1]),
    }),
    ..._createBoundedStatementPair({
      ...options,
      index: 1,
      pair: rightPair,
      partnerClaimBands: getConflictVerticalBands(leftPair[0]),
      partnerContextBands: getConflictVerticalBands(leftPair[1]),
    }),
  ];
}
