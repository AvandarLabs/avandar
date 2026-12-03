import { propEq } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { getAssociationFromInput } from "../getAssociationFromInput";
import {
  ambiguityMessage,
  ratioMessage,
  unresolvedMessage,
} from "../PdfNearestLabelReview.controls";
import {
  createReviewNeighbor,
  EXTRACTION_GUIDE_X,
  EXTRACTION_HEIGHT,
  EXTRACTION_SETTLED_X,
  EXTRACTION_START_X,
  EXTRACTION_TOP_Y,
  getReviewChoiceHalfStroke,
  getReviewSlotDiagnostic,
  PDF_REVIEW_ITEM,
  REVIEW_BOX_HALF_STROKE,
  REVIEW_CARD_WIDTH,
} from "../PdfNearestLabelReviewTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PdfNearestLabelReview.schema";

function _getExtractionCanvasBounds(): StockTextRectangle {
  const maxDeltaX = EXTRACTION_START_X - EXTRACTION_SETTLED_X;
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: STOCK_TEXT_CANVAS.y,
    width: Math.max(0.01, STOCK_TEXT_CANVAS.width - maxDeltaX),
    height: STOCK_TEXT_CANVAS.height,
  };
}

function _getExtractionBoxBounds(
  slot: TextSlot,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const choiceHalf = getReviewChoiceHalfStroke(theme);
  const paint = getStockTextPaint(slot);
  const hitsChoiceCorner =
    input.reviewedLabelId !== null &&
    Boolean(paint && paint.yMin < EXTRACTION_TOP_Y + choiceHalf);
  const left = EXTRACTION_SETTLED_X + REVIEW_BOX_HALF_STROKE;
  const boxRight =
    EXTRACTION_SETTLED_X + REVIEW_CARD_WIDTH - REVIEW_BOX_HALF_STROKE;
  const right = hitsChoiceCorner
    ? Math.min(
        boxRight,
        EXTRACTION_SETTLED_X + REVIEW_CARD_WIDTH + 8 - choiceHalf,
      )
    : boxRight;
  const local: StockTextRectangle = {
    x: left,
    y: EXTRACTION_TOP_Y + REVIEW_BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, EXTRACTION_HEIGHT - 2 * REVIEW_BOX_HALF_STROKE),
  };
  return getIntersectedStockBounds(local, _getExtractionCanvasBounds());
}

function _buildExtractionLabelBase(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const association = getAssociationFromInput(input);
  const chosenIndex =
    input.reviewedLabelId === null
      ? -1
      : input.labels.findIndex(propEq("id", input.reviewedLabelId));
  const labelPath: ReadonlyArray<string | number> =
    chosenIndex >= 0 ? ["labels", chosenIndex, "text"] : ["reviewedLabelId"];
  const labelText = association.chosenLabel?.text ?? unresolvedMessage.message;
  return {
    ...getStockLabelSlot(
      theme,
      PDF_REVIEW_ITEM,
      labelPath,
      labelText,
      EXTRACTION_SETTLED_X + 12,
      464,
      336,
      16,
      2,
    ),
    slotId: "extraction.label",
  };
}

function _buildExtractionBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const literalWidth = REVIEW_CARD_WIDTH - REVIEW_BOX_HALF_STROKE - 12;
  const coords = `≈ ${input.figure.x.toPrecision(4)}, ${input.figure.y.toPrecision(4)}`;
  return [
    _buildExtractionLabelBase(input, theme),
    getLiteralDataTextSlot({
      theme,
      item: PDF_REVIEW_ITEM,
      slotId: "extraction.figure",
      fieldPath: ["figure", "text"],
      text: input.figure.text,
      x: EXTRACTION_SETTLED_X + 12,
      y: 507,
      width: literalWidth,
    }),
    getLiteralDataTextSlot({
      theme,
      item: PDF_REVIEW_ITEM,
      slotId: "extraction.coordinates",
      fieldPath: ["figure"],
      text: coords,
      x: EXTRACTION_SETTLED_X + 12,
      y: 532,
      width: literalWidth,
    }),
  ];
}

function _buildExtractionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const diagnostic = getReviewSlotDiagnostic({
    theme,
    boxNeighbor: createReviewNeighbor("extraction.frame", "sketch.box"),
    shapeNeighbor: createReviewNeighbor("extraction.guide", "sketch.shape"),
    motionNeighbor: createReviewNeighbor(
      "extraction.slide",
      "motion.travel.easing",
    ),
  });
  return _buildExtractionBaseSlots(input, theme).map((slot) => {
    return {
      ...slot,
      availableBounds: _getExtractionBoxBounds(slot, input, theme),
      ...diagnostic,
    };
  });
}

function _buildRatioBases(
  ratio: number,
  right: number,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const labelBase = getStockLabelSlot(
    theme,
    PDF_REVIEW_ITEM,
    ["ambiguityThreshold"],
    ratioMessage.message,
    60,
    510,
    400,
    14,
    2,
  );
  const valueBase = getLiteralDataTextSlot({
    theme,
    item: PDF_REVIEW_ITEM,
    slotId: "status.ratioValue",
    fieldPath: ["ambiguityThreshold"],
    text: `≈ ${ratio.toPrecision(3)}`,
    x: 60,
    y: 552,
    width: Math.max(0.01, right - 60),
  });
  return [{ ...labelBase, slotId: "status.ratioLabel" }, valueBase];
}

function _buildRatioStatusSlots(
  input: Readonly<Input>,
  ratio: number,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  if (!input.showDistanceValues) {
    return [];
  }
  const top = 170 + 300 + REVIEW_BOX_HALF_STROKE;
  const right = EXTRACTION_GUIDE_X - REVIEW_BOX_HALF_STROKE;
  const bounds: StockTextRectangle = {
    x: STOCK_TEXT_CANVAS.x,
    y: top,
    width: Math.max(0.01, right - STOCK_TEXT_CANVAS.x),
    height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
  };
  const diagnostic = getReviewSlotDiagnostic({
    theme,
    boxNeighbor: createReviewNeighbor("sourcePage.frame", "sketch.box"),
    shapeNeighbor: createReviewNeighbor("extraction.guide", "sketch.shape"),
  });
  return _buildRatioBases(ratio, right, theme).map((slot) => {
    return { ...slot, availableBounds: bounds, ...diagnostic };
  });
}

function _buildAmbiguitySlot(theme: ResolvedVideoTheme): WrappedTextSlot {
  const top = 170 + 300 + REVIEW_BOX_HALF_STROKE;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PDF_REVIEW_ITEM,
      ["ambiguityThreshold"],
      ambiguityMessage.message,
      60,
      585,
      420,
      14,
      1,
    ),
    slotId: "status.ambiguity",
  };
  const paint = getStockTextPaint(base);
  const guideBottom =
    EXTRACTION_TOP_Y + EXTRACTION_HEIGHT + REVIEW_BOX_HALF_STROKE;
  const right =
    paint && paint.yMin < guideBottom
      ? EXTRACTION_GUIDE_X - REVIEW_BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.width;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: Math.max(0.01, right - STOCK_TEXT_CANVAS.x),
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getReviewSlotDiagnostic({
      theme,
      boxNeighbor: createReviewNeighbor("sourcePage.frame", "sketch.box"),
      shapeNeighbor: createReviewNeighbor("extraction.guide", "sketch.shape"),
    }),
  };
}

function _buildUnresolvedSlot(theme: ResolvedVideoTheme): WrappedTextSlot {
  const top = EXTRACTION_TOP_Y + EXTRACTION_HEIGHT + REVIEW_BOX_HALF_STROKE;
  return {
    ...getStockLabelSlot(
      theme,
      PDF_REVIEW_ITEM,
      ["reviewedLabelId"],
      unresolvedMessage.message,
      540,
      580,
      360,
      14,
      1,
    ),
    slotId: "status.unresolved",
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getReviewSlotDiagnostic({
      theme,
      boxNeighbor: createReviewNeighbor("extraction.frame", "sketch.box"),
      shapeNeighbor: createReviewNeighbor("extraction.guide", "sketch.shape"),
    }),
  };
}

/**
 * Declares extraction row and association status slots for
 * `getPdfNearestLabelReviewTextSlots`.
 */
export function getReviewExtractionAndStatusSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const association = getAssociationFromInput(input);
  return [
    ..._buildExtractionSlots(input, theme),
    ..._buildRatioStatusSlots(input, association.ratio, theme),
    ...(association.isAmbiguous ? [_buildAmbiguitySlot(theme)] : []),
    ...(input.reviewedLabelId === null ? [_buildUnresolvedSlot(theme)] : []),
  ];
}
