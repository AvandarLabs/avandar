import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  COMPARE_FINGERPRINT_Y,
  COMPARE_STROKE_LEFT_X,
  COMPARE_STROKE_RIGHT_X,
  createDriftNeighbor,
  DOCUMENT_DRIFT_ITEM,
  getDriftPageBottomY,
  getDriftSlotDiagnostic,
  getDriftStrokeHalf,
  isDriftInputMatched,
  LAST_TEXT_RULE_Y,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  SAVED_PAGE_X,
  SAVED_PAGE_Y,
} from "../DocumentDriftTextGeometry";
import {
  ordinalMessage,
  pageMessage,
} from "../DocumentRegionDriftCheck.controls";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DocumentRegionDriftCheck.schema";

type ComparisonSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildPageSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const top = LAST_TEXT_RULE_Y + BOX_HALF_STROKE;
  const bottom = SAVED_PAGE_Y + PAGE_HEIGHT - BOX_HALF_STROKE;
  const right = SAVED_PAGE_X + PAGE_WIDTH - BOX_HALF_STROKE;
  return {
    ...getStockLabelSlot(
      theme,
      DOCUMENT_DRIFT_ITEM,
      ["saved", "page"],
      `${pageMessage.message}: ${input.saved.page}`,
      52,
      360,
      280,
      12,
      1,
    ),
    availableBounds: {
      x: 0,
      y: top,
      width: right,
      height: Math.max(0.01, bottom - top),
    },
    ...getDriftSlotDiagnostic({
      theme,
      boxNeighbor: createDriftNeighbor("page.saved", "sketch.box"),
      shapeNeighbor: createDriftNeighbor(
        "page.saved.textRules",
        "sketch.shape",
      ),
      motionNeighbor: createDriftNeighbor("drift.scene", "motion.reveal"),
      includeReveal: true,
    }),
  };
}

function _buildDetectorOrdinalSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const top = Math.max(
    getDriftPageBottomY(input, theme, "current"),
    COMPARE_FINGERPRINT_Y + getDriftStrokeHalf(theme, "emphasis"),
  );
  return {
    ...getStockLabelSlot(
      theme,
      DOCUMENT_DRIFT_ITEM,
      ["current", "detectorOrdinal"],
      `${ordinalMessage.message}: ${input.current.detectorOrdinal}`,
      508,
      480,
      400,
      12,
      2,
    ),
    availableBounds: {
      x: COMPARE_STROKE_RIGHT_X,
      y: top,
      width: STOCK_TEXT_CANVAS.width - COMPARE_STROKE_RIGHT_X,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getDriftSlotDiagnostic({
      theme,
      boxNeighbor: createDriftNeighbor("page.current", "sketch.box"),
      shapeNeighbor: createDriftNeighbor(
        "comparison.fingerprintStroke",
        "sketch.shape",
      ),
      motionNeighbor: createDriftNeighbor("page.current", "motion.travel"),
      includeTravel: true,
      includeReveal: true,
    }),
  };
}

type ComparisonLiteralSpec = {
  side: "saved" | "current";
  kind: "header" | "fingerprint";
  text: string;
  y: number;
};

function _buildComparisonLiteralSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  spec: Readonly<ComparisonLiteralSpec>,
): SingleLineTextSlot {
  const isSaved = spec.side === "saved";
  const top = getDriftPageBottomY(input, theme, spec.side);
  const left = isSaved ? 0 : COMPARE_STROKE_RIGHT_X;
  const right = isSaved ? COMPARE_STROKE_LEFT_X : STOCK_TEXT_CANVAS.width;
  const x = isSaved ? 52 : 508;
  const strokeName = `comparison.${spec.kind}Stroke`;
  return {
    ...getLiteralDataTextSlot({
      theme,
      item: DOCUMENT_DRIFT_ITEM,
      slotId: `${spec.side}.${spec.kind}`,
      fieldPath: [spec.side, spec.kind],
      text: spec.text,
      x,
      y: spec.y,
      width: right - x,
    }),
    availableBounds: {
      x: left,
      y: top,
      width: Math.max(0.01, right - left),
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getDriftSlotDiagnostic({
      theme,
      boxNeighbor: createDriftNeighbor(`page.${spec.side}`, "sketch.box"),
      shapeNeighbor: createDriftNeighbor(strokeName, "sketch.shape"),
      motionNeighbor: createDriftNeighbor(
        isSaved ? strokeName : "page.current",
        isSaved ? "motion.reveal" : "motion.travel",
      ),
      includeTravel: !isSaved,
      includeReveal: true,
    }),
  };
}

function _buildReviewStatusSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const matched = isDriftInputMatched(input);
  const key = matched ? "matched" : "review";
  const top = Math.max(
    getDriftPageBottomY(input, theme, "saved"),
    getDriftPageBottomY(input, theme, "current"),
    COMPARE_FINGERPRINT_Y + getDriftStrokeHalf(theme, "emphasis"),
  );
  return {
    ...getStockLabelSlot(
      theme,
      DOCUMENT_DRIFT_ITEM,
      ["labels", key],
      matched ? input.labels.matched : input.labels.review,
      52,
      500,
      856,
      18,
      2,
    ),
    availableBounds: {
      x: 0,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getDriftSlotDiagnostic({
      theme,
      boxNeighbor: createDriftNeighbor("page.current", "sketch.box"),
      shapeNeighbor: createDriftNeighbor("review.latch", "sketch.shape"),
      motionNeighbor: createDriftNeighbor("review.latch", "motion.entrance"),
      includeTravel: true,
      includeReveal: true,
      includeEntrance: true,
    }),
  };
}

/**
 * Declares `saved.page`, optional `current.detectorOrdinal`, comparison
 * literal tags, and `labels.matched`/`labels.review` for
 * `getDocumentDriftTextSlots`.
 */
export function getDocumentDriftComparisonSlots({
  input,
  theme,
}: Readonly<ComparisonSlotsOptions>): TextSlot[] {
  return [
    _buildPageSlot(input, theme),
    ...(input.showDetectorOrdinal
      ? [_buildDetectorOrdinalSlot(input, theme)]
      : []),
    _buildComparisonLiteralSlot(input, theme, {
      side: "saved",
      kind: "header",
      text: input.saved.header,
      y: 416,
    }),
    _buildComparisonLiteralSlot(input, theme, {
      side: "current",
      kind: "header",
      text: input.current.header,
      y: 416,
    }),
    _buildComparisonLiteralSlot(input, theme, {
      side: "saved",
      kind: "fingerprint",
      text: input.saved.fingerprint,
      y: 450,
    }),
    _buildComparisonLiteralSlot(input, theme, {
      side: "current",
      kind: "fingerprint",
      text: input.current.fingerprint,
      y: 450,
    }),
    _buildReviewStatusSlot(input, theme),
  ];
}
