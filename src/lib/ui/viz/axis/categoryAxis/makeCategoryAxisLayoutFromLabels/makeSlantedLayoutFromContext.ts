import { prop } from "@avandar/utils";
import {
  LABEL_GAP,
  MAX_PADDING_SHARE,
  MIN_AXIS_HEIGHT,
  SLANTED_LABEL_OFFSET,
} from "@/lib/ui/viz/axis/categoryAxis/categoryAxis.constants";
import { getSlotWidthFromLayoutContext } from "@/lib/ui/viz/axis/categoryAxis/makeCategoryAxisLayoutFromLabels/getSlotWidthFromLayoutContext";
import { shortenLabels } from "@/lib/ui/viz/axis/categoryAxis/shortenLabels/shortenLabels";
import { clamp } from "@/lib/ui/viz/axis/clamp";
import type {
  CategoryAxisLayout,
  LayoutContext,
} from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisLayout.types";

/** Least distance between two parallel slanted labels. */
const SLANTED_LINE_PITCH = 13;

/** Recharts places a tick this far below the top of the axis. */
const TICK_OFFSET = 8;

/** Space kept between a slanted label and the edge of its area. */
const EDGE_GAP = 2;

/** Room made for a slanted label that would run off the side of the chart. */
const MIN_EDGE_LABEL_WIDTH = 80;

type Padding = CategoryAxisLayout["padding"];

/** The sine and cosine of a slant, and how far half a line reaches. */
type Slant = { sin: number; cos: number; halfLineX: number; halfLineY: number };

function _makeSlant(angle: number): Slant {
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  return {
    sin,
    cos,
    halfLineX: (SLANTED_LINE_PITCH / 2) * sin,
    halfLineY: (SLANTED_LINE_PITCH / 2) * cos,
  };
}

function _getSlantedPadding({
  context,
  angle,
  slant,
  maxLength,
}: Readonly<{
  context: LayoutContext;
  angle: number;
  slant: Slant;
  maxLength: number;
}>): Padding {
  const { geometry, leftRoom, minPadding, widestLabel } = context;
  const reach =
    Math.min(widestLabel, maxLength, MIN_EDGE_LABEL_WIDTH) * slant.cos +
    slant.halfLineX +
    EDGE_GAP;
  const edgePadding = clamp({
    value: angle < 0 ? reach - leftRoom : reach,
    low: minPadding,
    high: Math.max(0, geometry.plotWidth) * MAX_PADDING_SHARE,
  });
  return angle < 0
    ? { left: edgePadding, right: minPadding }
    : { left: minPadding, right: edgePadding };
}

/** The longest each label can be before it runs off the side of the chart. */
function _getLengthsToEdge({
  context,
  angle,
  slant,
  padding,
}: Readonly<{
  context: LayoutContext;
  angle: number;
  slant: Slant;
  padding: Padding;
}>): number[] {
  const { geometry, labels, leftRoom, slotType } = context;
  const slotWidth = getSlotWidthFromLayoutContext({ context, padding });
  const firstTickOffset =
    slotType === "band" || labels.length === 1 ? slotWidth / 2 : 0;
  return labels.map((_label, index) => {
    const tickX = padding.left + firstTickOffset + index * slotWidth;
    const room = angle < 0 ? leftRoom + tickX : geometry.plotWidth - tickX;
    return (room - slant.halfLineX - EDGE_GAP) / slant.cos;
  });
}

function _getEveryNth({
  context,
  padding,
  slant,
  longestLabel,
}: Readonly<{
  context: LayoutContext;
  padding: Padding;
  slant: Slant;
  longestLabel: number;
}>): number {
  // Neighbors clear each other side by side, or end to end at small angles.
  const minTickDistance = Math.min(
    SLANTED_LINE_PITCH / slant.sin,
    (longestLabel + LABEL_GAP) / slant.cos,
  );
  const slotWidth = getSlotWidthFromLayoutContext({ context, padding });
  return slotWidth > 0
    ? Math.max(1, Math.ceil(minTickDistance / slotWidth))
    : Math.max(1, context.labels.length);
}

/**
 * Lays labels on parallel slanted lines. They are shortened to fit the height
 * and the sides of the chart, and skipped when they would touch.
 */
export function makeSlantedLayoutFromContext({
  context,
  angle,
}: Readonly<{ context: LayoutContext; angle: number }>): CategoryAxisLayout {
  const { geometry, labels, maxHeight, measureText } = context;
  const slant = _makeSlant(angle);
  const margin =
    TICK_OFFSET + SLANTED_LABEL_OFFSET + slant.halfLineY + EDGE_GAP;
  const maxLength = Math.min(
    (maxHeight - margin) / slant.sin,
    Math.max(0, geometry.plotWidth) * 2 * MAX_PADDING_SHARE,
  );
  const padding = _getSlantedPadding({ context, angle, slant, maxLength });
  const shortenedLabels = shortenLabels({
    labels,
    maxWidths: _getLengthsToEdge({ context, angle, slant, padding }).map(
      (lengthToEdge) => {
        return Math.min(maxLength, lengthToEdge);
      },
    ),
    measureText,
  });
  const longestLabel = Math.max(
    ...shortenedLabels.map(prop("text")).map(measureText),
  );

  return {
    angle,
    everyNth: _getEveryNth({ context, padding, slant, longestLabel }),
    height: clamp({
      value: Math.ceil(margin + longestLabel * slant.sin),
      low: MIN_AXIS_HEIGHT,
      high: maxHeight,
    }),
    padding,
    labels: shortenedLabels.map(({ text, isShortened }, index) => {
      return { fullText: labels[index]!, lines: [text], isShortened };
    }),
  };
}
