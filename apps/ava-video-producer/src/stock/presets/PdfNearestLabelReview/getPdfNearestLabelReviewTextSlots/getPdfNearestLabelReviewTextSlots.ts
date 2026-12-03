import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getAssociationFromInput } from "../getAssociationFromInput";
import { getReviewExtractionAndStatusSlots } from "./getReviewExtractionAndStatusSlots";
import { getReviewTopAndRailSlots } from "./getReviewTopAndRailSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../PdfNearestLabelReview.schema";

function _doOverlapVertically(
  first: TextSlot | undefined,
  second: TextSlot | undefined,
): boolean {
  if (!first || !second) {
    return false;
  }
  const firstPaint = getStockTextPaint(first);
  const secondPaint = getStockTextPaint(second);
  if (!firstPaint || !secondPaint) {
    return false;
  }
  return (
    firstPaint.yMax > secondPaint.yMin && firstPaint.yMin < secondPaint.yMax
  );
}

function _buildRailRelations(
  slots: readonly TextSlot[],
  showDistanceValues: boolean,
): StockTextNeighbors[] {
  return [0, 1].flatMap((index) => {
    const indexId = `labels.${index}.index`;
    const textId = `labels.${index}.text`;
    const distanceId = `labels.${index}.distance`;
    const indexSlot = slots.find((slot) => {
      return slot.slotId === indexId;
    });
    const distanceSlot = showDistanceValues
      ? slots.find((slot) => {
          return slot.slotId === distanceId;
        })
      : undefined;
    const indexOverlapsDistance = _doOverlapVertically(indexSlot, distanceSlot);
    return [
      {
        slotId: indexId,
        right: indexOverlapsDistance ? [textId, distanceId] : [textId],
      },
      {
        slotId: textId,
        left: [indexId],
        below: showDistanceValues ? [distanceId] : undefined,
      },
      ...(showDistanceValues
        ? [
            {
              slotId: distanceId,
              above: [textId],
              left: indexOverlapsDistance ? [indexId] : undefined,
            },
          ]
        : []),
    ];
  });
}

function _buildStatusRelations(
  input: Readonly<Input>,
  isAmbiguous: boolean,
): StockTextNeighbors[] {
  const hasRatio = input.showDistanceValues;
  const hasUnresolved = input.reviewedLabelId === null;
  return [
    ...(hasRatio
      ? [
          {
            slotId: "status.ratioLabel",
            below: isAmbiguous
              ? ["status.ratioValue", "status.ambiguity"]
              : ["status.ratioValue"],
          },
          {
            slotId: "status.ratioValue",
            above: ["status.ratioLabel"],
            below: isAmbiguous ? ["status.ambiguity"] : undefined,
          },
        ]
      : []),
    ...(isAmbiguous
      ? [
          {
            slotId: "status.ambiguity",
            above: hasRatio
              ? ["status.ratioLabel", "status.ratioValue"]
              : undefined,
            right: hasUnresolved ? ["status.unresolved"] : undefined,
          },
        ]
      : []),
    ...(hasUnresolved
      ? [
          {
            slotId: "status.unresolved",
            left: isAmbiguous ? ["status.ambiguity"] : undefined,
          },
        ]
      : []),
  ];
}

/**
 * Declares every painted text slot for `pdf-nearest-label-review` using pure
 * authored geometry and transitive clearance chains.
 *
 * Called by `pdfNearestLabelReviewContract` for Node preflight and by
 * `PdfNearestLabelReview` for checked SVG drawing.
 */
export function getPdfNearestLabelReviewTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): TextSlot[] {
  const association = getAssociationFromInput(input);
  const rawSlots = [
    ...getReviewTopAndRailSlots(input, association.distances, theme),
    ...getReviewExtractionAndStatusSlots(input, theme),
  ];
  const relations: StockTextNeighbors[] = [
    { slotId: "copy.context", below: ["copy.source"] },
    { slotId: "copy.source", above: ["copy.context"] },
    ..._buildRailRelations(rawSlots, input.showDistanceValues),
    {
      slotId: "extraction.label",
      below: ["extraction.figure", "extraction.coordinates"],
    },
    {
      slotId: "extraction.figure",
      above: ["extraction.label"],
      below: ["extraction.coordinates"],
    },
    {
      slotId: "extraction.coordinates",
      above: ["extraction.label", "extraction.figure"],
    },
    ..._buildStatusRelations(input, association.isAmbiguous),
  ];
  return [...withStockTextClearance(rawSlots, relations)];
}
