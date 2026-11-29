import { getRoundedRectInsetFromTextSlot } from "../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Provenance Peelback slots and neighbors. */
export const PROVENANCE_ITEM = "provenance-peelback";
/** Authored width of the summary card and every source sheet. */
export const PROVENANCE_CARD_WIDTH = 400;
/** Authored height of the summary card and selected source sheet. */
export const PROVENANCE_PRIMARY_HEIGHT = 250;
/** Authored height of non-selected source sheets. */
export const PROVENANCE_OTHER_HEIGHT = 220;
/** Base corner token radius on summary and source sheet rectangles. */
export const PROVENANCE_CARD_CORNER = 3;
/** Half of the default 1 px SVG stroke on cards and citation tab. */
export const PROVENANCE_CARD_HALF_STROKE = 0.5;
/** Local bounds of the `CitationTab` rectangle inside `ProvenanceSummary`. */
export const CITATION_TAB_RECT = {
  x: 16,
  y: 220,
  width: 384,
  height: 30,
} as const;
/** Local x of `FocalCitation`'s vertical leg inside settled summary coords. */
export const FOCAL_LINK_SUMMARY_LOCAL_X = 416;
/** Local x of `FocalCitation`'s vertical leg inside selected source coords. */
export const FOCAL_LINK_SOURCE_LOCAL_X = -16;
/** Local y of the selected source's `CitationUnderline` and link arrival. */
export const CITATION_UNDERLINE_Y = 96;
/** Fan rotation magnitude in degrees applied to non-selected fan sheets. */
export const FAN_ANGLE_DEG = 2;

type CardBoundsOptions = {
  slot: TextSlot;
  width: number;
  height: number;
  cornerRadius: number;
  angleDeg: number;
};

function _getRotatedBounds(options: {
  slot: TextSlot;
  width: number;
  height: number;
  angleDeg: number;
}): { xMin: number; xMax: number; yMin: number; yMax: number } {
  const { slot, width, height, angleDeg } = options;
  const paint = getStockTextPaint(slot);
  const pxMin = paint ? paint.xMin : slot.x;
  const pxMax = paint ? paint.xMax : slot.x + slot.width;
  const pyMin = paint ? paint.yMin : slot.y - slot.fontSize;
  const pyMax = paint ? paint.yMax : slot.y;
  const centerX = width / 2;
  const centerY = height / 2;
  const radians = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(radians);
  const tan = Math.tan(radians);
  const halfX = centerX - PROVENANCE_CARD_HALF_STROKE;
  const halfY = centerY - PROVENANCE_CARD_HALF_STROKE;
  const rotYMin =
    centerY -
    halfY / cos +
    Math.max((pxMin - centerX) * tan, (pxMax - centerX) * tan);
  const rotYMax =
    centerY +
    halfY / cos +
    Math.min((pxMin - centerX) * tan, (pxMax - centerX) * tan);
  const rotXMin =
    centerX -
    halfX / cos +
    Math.max(-(pyMin - centerY) * tan, -(pyMax - centerY) * tan);
  const rotXMax =
    centerX +
    halfX / cos +
    Math.min(-(pyMin - centerY) * tan, -(pyMax - centerY) * tan);
  return {
    xMin: Math.ceil(rotXMin * 64) / 64,
    xMax: Math.floor(rotXMax * 64) / 64,
    yMin: Math.ceil(rotYMin * 64) / 64,
    yMax: Math.floor(rotYMax * 64) / 64,
  };
}

/**
 * Returns the axis-aligned upright interior of a rounded (and optionally
 * fan-rotated) Provenance card for `getProvenanceSummarySlots` and
 * `getProvenanceSourceSlots`.
 */
export function getProvenanceCardBounds({
  slot,
  width,
  height,
  cornerRadius,
  angleDeg,
}: Readonly<CardBoundsOptions>): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width,
    height,
    radius: cornerRadius,
    stroke: PROVENANCE_CARD_HALF_STROKE,
  });
  const baseXMin = PROVENANCE_CARD_HALF_STROKE + inset;
  const baseXMax = width - PROVENANCE_CARD_HALF_STROKE - inset;
  const baseYMin = PROVENANCE_CARD_HALF_STROKE;
  const baseYMax = height - PROVENANCE_CARD_HALF_STROKE;
  const rotated =
    angleDeg !== 0
      ? _getRotatedBounds({ slot, width, height, angleDeg })
      : undefined;
  const xMin = rotated ? Math.max(baseXMin, rotated.xMin) : baseXMin;
  const xMax = rotated ? Math.min(baseXMax, rotated.xMax) : baseXMax;
  const yMin = rotated ? Math.max(baseYMin, rotated.yMin) : baseYMin;
  const yMax = rotated ? Math.min(baseYMax, rotated.yMax) : baseYMax;
  return {
    x: xMin,
    y: yMin,
    width: Math.max(0.01, xMax - xMin),
    height: Math.max(0.01, yMax - yMin),
  };
}

/** Creates a canonical non-text neighbor identity for Provenance slots. */
export function createProvenanceNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PROVENANCE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}
