import { propEq } from "@avandar/utils";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createReviewNeighbor,
  EXTRACTION_GUIDE_X,
  EXTRACTION_TOP_Y,
  getReviewChoiceHalfStroke,
  getReviewSlotDiagnostic,
  PDF_REVIEW_ITEM,
  RAIL_CARD_HEIGHT,
  REVIEW_BOX_HALF_STROKE,
  SOURCE_GUIDE_Y,
} from "../PdfNearestLabelReviewTextGeometry";
import { getReviewRailSlots } from "./getReviewRailSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PdfNearestLabelReview.schema";

/** Vertical span and right clearance boundary imposed by `ReviewChoiceMark`. */
export type ReviewChoiceBand = Readonly<{
  hasReviewedChoice: boolean;
  topY: number;
  bottomY: number;
  rightLimit: number;
}>;

function _getChoiceBand(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReviewChoiceBand {
  const choiceHalf = getReviewChoiceHalfStroke(theme);
  if (input.reviewedLabelId === null) {
    return {
      hasReviewedChoice: false,
      topY: 190 - choiceHalf,
      bottomY: 382 + choiceHalf,
      rightLimit: Math.min(920, 928 - choiceHalf),
    };
  }
  const chosenIndex = input.labels.findIndex(
    propEq("id", input.reviewedLabelId),
  );
  const choiceY = 225 + Math.max(0, chosenIndex) * 95;
  return {
    hasReviewedChoice: true,
    topY: choiceY - choiceHalf,
    bottomY: EXTRACTION_TOP_Y + choiceHalf,
    rightLimit: 908 - choiceHalf,
  };
}

function _getWrappedTopObstacles(
  slot: WrappedTextSlot,
  figurePaint: ReturnType<typeof getStockTextPaint>,
): number {
  const lines = getStockSlotLineBounds(slot);
  const figureBottom =
    figurePaint &&
    lines.some((line) => {
      return line.xMax > figurePaint.xMin && line.xMin < figurePaint.xMax;
    })
      ? figurePaint.yMin
      : STOCK_TEXT_CANVAS.height;
  const guideBottom = lines.some((line) => {
    return (
      line.xMax > 100 && line.xMin < EXTRACTION_GUIDE_X + REVIEW_BOX_HALF_STROKE
    );
  })
    ? SOURCE_GUIDE_Y - REVIEW_BOX_HALF_STROKE
    : STOCK_TEXT_CANVAS.height;
  const railBottom = lines.some((line) => {
    return line.xMax > 540 - REVIEW_BOX_HALF_STROKE;
  })
    ? 185 - REVIEW_BOX_HALF_STROKE
    : STOCK_TEXT_CANVAS.height;
  return Math.min(
    170 - REVIEW_BOX_HALF_STROKE,
    figureBottom,
    guideBottom,
    railBottom,
  );
}

function _buildTopCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  figureSlot: SingleLineTextSlot,
): WrappedTextSlot[] {
  const figurePaint = getStockTextPaint(figureSlot);
  const diagnostic = getReviewSlotDiagnostic({
    theme,
    boxNeighbor: createReviewNeighbor("sourcePage.frame", "sketch.box"),
    shapeNeighbor: createReviewNeighbor("figure.guide", "sketch.shape"),
  });
  const contextSlot = getStockLabelSlot(
    theme,
    PDF_REVIEW_ITEM,
    ["copy", "context"],
    input.copy.context,
    60,
    42,
    840,
    18,
    2,
  );
  const sourceSlot = getStockLabelSlot(
    theme,
    PDF_REVIEW_ITEM,
    ["copy", "source"],
    input.copy.source,
    60,
    80,
    400,
    14,
    3,
  );
  return [contextSlot, sourceSlot].map((slot) => {
    const bottom = _getWrappedTopObstacles(slot, figurePaint);
    return {
      ...slot,
      availableBounds: { ...STOCK_TEXT_CANVAS, height: Math.max(0.01, bottom) },
      ...diagnostic,
    };
  });
}

function _getResultBounds(
  base: WrappedTextSlot,
  theme: ResolvedVideoTheme,
  choiceBand: ReviewChoiceBand,
): StockTextRectangle {
  const lines = getStockSlotLineBounds(base);
  const choiceHalf = getReviewChoiceHalfStroke(theme);
  const hitsChoiceBand = lines.some((line) => {
    return line.yMax > choiceBand.topY && line.yMin < choiceBand.bottomY;
  });
  const hitsReturn =
    choiceBand.hasReviewedChoice &&
    lines.some((line) => {
      return line.xMax > 900;
    });
  const left = EXTRACTION_GUIDE_X + REVIEW_BOX_HALF_STROKE;
  const top = 280 + RAIL_CARD_HEIGHT + REVIEW_BOX_HALF_STROKE;
  const right = hitsChoiceBand
    ? Math.min(STOCK_TEXT_CANVAS.width, choiceBand.rightLimit)
    : STOCK_TEXT_CANVAS.width;
  const bottom = hitsReturn
    ? Math.min(
        EXTRACTION_TOP_Y - REVIEW_BOX_HALF_STROKE,
        EXTRACTION_TOP_Y - choiceHalf,
      )
    : EXTRACTION_TOP_Y - REVIEW_BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildResultHeadingSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  choiceBand: ReviewChoiceBand,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    PDF_REVIEW_ITEM,
    ["copy", "result"],
    input.copy.result,
    540,
    395,
    360,
    14,
    3,
  );
  return {
    ...base,
    availableBounds: _getResultBounds(base, theme, choiceBand),
    ...getReviewSlotDiagnostic({
      theme,
      boxNeighbor: createReviewNeighbor("extraction.frame", "sketch.box"),
      shapeNeighbor: createReviewNeighbor("reviewChoice.mark", "sketch.shape"),
    }),
  };
}

function _buildFigureSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  topSlots: readonly WrappedTextSlot[],
): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: PDF_REVIEW_ITEM,
    slotId: "figure.text",
    fieldPath: ["figure", "text"],
    text: input.figure.text,
    x: 100,
    y: 145,
    width: STOCK_TEXT_CANVAS.width - 100,
  });
  const figurePaint = getStockTextPaint(base);
  const topLimit = topSlots.reduce<number>((currentTop, topSlot) => {
    if (!figurePaint) {
      return currentTop;
    }
    const overlapping = getStockSlotLineBounds(topSlot).filter((line) => {
      return line.xMax > figurePaint.xMin && line.xMin < figurePaint.xMax;
    });
    return overlapping.reduce<number>((innerTop, line) => {
      return Math.max(innerTop, line.yMax);
    }, currentTop);
  }, STOCK_TEXT_CANVAS.y);
  const bottomLimit = SOURCE_GUIDE_Y - REVIEW_BOX_HALF_STROKE;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: topLimit,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottomLimit - topLimit),
    },
    ...getReviewSlotDiagnostic({
      theme,
      shapeNeighbor: createReviewNeighbor("figure.guide", "sketch.shape"),
    }),
  };
}

/**
 * Declares top copy, source figure, and candidate rail slots for
 * `getPdfNearestLabelReviewTextSlots`.
 */
export function getReviewTopAndRailSlots(
  input: Readonly<Input>,
  distances: readonly number[],
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const choiceBand = _getChoiceBand(input, theme);
  const figureProbe = getLiteralDataTextSlot({
    theme,
    item: PDF_REVIEW_ITEM,
    slotId: "figure.text",
    fieldPath: ["figure", "text"],
    text: input.figure.text,
    x: 100,
    y: 145,
    width: STOCK_TEXT_CANVAS.width - 100,
  });
  const topCopy = _buildTopCopySlots(input, theme, figureProbe);
  const resultCopy = _buildResultHeadingSlot(input, theme, choiceBand);
  const figureSlot = _buildFigureSlot(input, theme, topCopy);
  const railSlots = getReviewRailSlots(input, distances, theme, choiceBand);
  return [...topCopy, resultCopy, figureSlot, ...railSlots];
}
