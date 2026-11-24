import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createProseLedgerNeighbor,
  getProseSlotDiagnostic,
  OBSERVATION_BOTTOM_OUTER_Y,
  OBSERVATION_TOP_OUTER_Y,
  PROSE_LEDGER_ITEM,
  type ProseLedgerDiagnostic,
} from "../ProseLedgerTextGeometry";
import {
  methodMessages,
  reviewMessages,
} from "../ProseMeasurementLedger.controls";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProseMeasurementLedger.schema";

type HeadingOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type HeadingSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: 14 | 18;
  bounds?: StockTextRectangle;
  diagnostic: ProseLedgerDiagnostic | undefined;
};

const RESULT_BOUNDS: StockTextRectangle = {
  x: 0,
  y: 0,
  width: STOCK_TEXT_CANVAS.width,
  height: OBSERVATION_TOP_OUTER_Y,
};

const BOTTOM_BOUNDS: StockTextRectangle = {
  x: 0,
  y: OBSERVATION_BOTTOM_OUTER_Y,
  width: STOCK_TEXT_CANVAS.width,
  height: STOCK_TEXT_CANVAS.height - OBSERVATION_BOTTOM_OUTER_Y,
};

function _buildHeadingSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<HeadingSpec>,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    PROSE_LEDGER_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    2,
  );
  return {
    ...base,
    ...(spec.bounds ? { availableBounds: spec.bounds } : {}),
    ...spec.diagnostic,
  };
}

function _getTopSpecs(
  input: Readonly<Input>,
  revealOnly: ProseLedgerDiagnostic | undefined,
  cardAdjacent: ProseLedgerDiagnostic | undefined,
): HeadingSpec[] {
  return [
    {
      fieldPath: ["copy", "context"],
      text: input.copy.context,
      x: 52,
      y: 40,
      width: 856,
      fontSize: 18,
      diagnostic: revealOnly,
    },
    {
      fieldPath: ["copy", "source"],
      text: input.copy.source,
      x: 52,
      y: 96,
      width: 856,
      fontSize: 14,
      diagnostic: revealOnly,
    },
    {
      fieldPath: ["copy", "result"],
      text: input.copy.result,
      x: 52,
      y: 280,
      width: 856,
      fontSize: 14,
      bounds: RESULT_BOUNDS,
      diagnostic: cardAdjacent,
    },
  ];
}

function _getBottomSpecs(
  input: Readonly<Input>,
  cardAdjacent: ProseLedgerDiagnostic | undefined,
): HeadingSpec[] {
  return [
    {
      fieldPath: ["method"],
      text: methodMessages[input.method].message,
      x: 52,
      y: 552,
      width: 400,
      fontSize: 14,
      bounds: BOTTOM_BOUNDS,
      diagnostic: cardAdjacent,
    },
    {
      fieldPath: ["reviewState"],
      text: reviewMessages[input.reviewState].message,
      x: 508,
      y: 552,
      width: 400,
      fontSize: 14,
      bounds: BOTTOM_BOUNDS,
      diagnostic: cardAdjacent,
    },
  ];
}

/**
 * Declares `copy.context`, `copy.source`, `copy.result`, `method`, and
 * `reviewState` slots with frame-box clearance for `getProseLedgerTextSlots`.
 */
export function getProseHeadingSlots({
  input,
  theme,
}: Readonly<HeadingOptions>): WrappedTextSlot[] {
  const revealOnly = getProseSlotDiagnostic({
    theme,
    neighbor: createProseLedgerNeighbor("proseLedger", "motion.reveal"),
  });
  const cardAdjacent = getProseSlotDiagnostic({
    theme,
    neighbor: createProseLedgerNeighbor("observations.frames", "sketch.box"),
    includeBox: true,
  });
  return [
    ..._getTopSpecs(input, revealOnly, cardAdjacent),
    ..._getBottomSpecs(input, cardAdjacent),
  ].map((spec) => {
    return _buildHeadingSlot(theme, spec);
  });
}
