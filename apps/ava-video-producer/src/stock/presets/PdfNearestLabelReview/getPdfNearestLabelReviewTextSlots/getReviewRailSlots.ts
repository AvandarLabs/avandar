import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  createReviewNeighbor,
  getReviewSlotDiagnostic,
  PDF_REVIEW_ITEM,
  RAIL_CARD_HEIGHT,
  REVIEW_BOX_HALF_STROKE,
  REVIEW_CARD_WIDTH,
} from "../PdfNearestLabelReviewTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReviewChoiceBand } from "./getReviewTopAndRailSlots";

function _getRailCardBounds(
  slot: TextSlot,
  cardY: number,
  theme: ResolvedVideoTheme,
  choiceBand: ReviewChoiceBand,
): StockTextRectangle {
  const radius = theme.semantic.corner.chip * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: REVIEW_CARD_WIDTH,
    height: RAIL_CARD_HEIGHT,
    radius,
    stroke: REVIEW_BOX_HALF_STROKE,
    top: cardY,
  });
  const paint = getStockTextPaint(slot);
  const hitsChoice =
    choiceBand.hasReviewedChoice &&
    Boolean(
      paint && paint.yMax > choiceBand.topY && paint.yMin < choiceBand.bottomY,
    );
  const left = 540 + REVIEW_BOX_HALF_STROKE + inset;
  const cardRight = 540 + REVIEW_CARD_WIDTH - REVIEW_BOX_HALF_STROKE - inset;
  const right = hitsChoice
    ? Math.min(cardRight, choiceBand.rightLimit)
    : cardRight;
  return {
    x: left,
    y: cardY + REVIEW_BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, RAIL_CARD_HEIGHT - 2 * REVIEW_BOX_HALF_STROKE),
  };
}

function _buildRailDistanceSlot(
  index: number,
  cardY: number,
  distance: number,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  return getLiteralDataTextSlot({
    theme,
    item: PDF_REVIEW_ITEM,
    slotId: `labels.${index}.distance`,
    fieldPath: ["labels", index],
    text: `≈ ${distance.toPrecision(3)}`,
    x: 582,
    y: cardY + 78,
    width: 540 + REVIEW_CARD_WIDTH - REVIEW_BOX_HALF_STROKE - 582,
  });
}

function _buildRailBases(
  input: Readonly<Input>,
  index: number,
  cardY: number,
  distance: number,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const indexBase = getStockLabelSlot(
    theme,
    PDF_REVIEW_ITEM,
    ["labels", index],
    String(index + 1),
    550,
    cardY + 24,
    22,
    14,
    1,
  );
  const textBase = getStockLabelSlot(
    theme,
    PDF_REVIEW_ITEM,
    ["labels", index, "text"],
    input.labels[index].text,
    582,
    cardY + 24,
    306,
    16,
    2,
  );
  return [
    { ...indexBase, slotId: `labels.${index}.index` },
    textBase,
    ...(input.showDistanceValues
      ? [_buildRailDistanceSlot(index, cardY, distance, theme)]
      : []),
  ];
}

/**
 * Declares candidate label rail card slots for `getReviewTopAndRailSlots`.
 */
export function getReviewRailSlots(
  input: Readonly<Input>,
  distances: readonly number[],
  theme: ResolvedVideoTheme,
  choiceBand: ReviewChoiceBand,
): TextSlot[] {
  return input.labels.flatMap((_label, index) => {
    const cardY = 185 + index * 95;
    const diagnostic = getReviewSlotDiagnostic({
      theme,
      boxNeighbor: createReviewNeighbor(`labels.${index}.card`, "sketch.box"),
      shapeNeighbor: createReviewNeighbor("reviewChoice.mark", "sketch.shape"),
    });
    return _buildRailBases(input, index, cardY, distances[index], theme).map(
      (slot) => {
        return {
          ...slot,
          availableBounds: _getRailCardBounds(slot, cardY, theme, choiceBand),
          ...diagnostic,
        };
      },
    );
  });
}
