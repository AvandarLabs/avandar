import {
  LABEL_GAP,
  LABEL_LINE_HEIGHT,
  MAX_PADDING_SHARE,
  MIN_AXIS_HEIGHT,
} from "@/lib/ui/viz/axis/categoryAxis/categoryAxis.constants";
import { getSlotWidthFromLayoutContext } from "@/lib/ui/viz/axis/categoryAxis/makeCategoryAxisLayoutFromLabels/getSlotWidthFromLayoutContext";
import { makeSlantedLayoutFromContext } from "@/lib/ui/viz/axis/categoryAxis/makeCategoryAxisLayoutFromLabels/makeSlantedLayoutFromContext";
import { shortenLabels } from "@/lib/ui/viz/axis/categoryAxis/shortenLabels/shortenLabels";
import { wrapLabel } from "@/lib/ui/viz/axis/categoryAxis/wrapLabel/wrapLabel";
import { clamp } from "@/lib/ui/viz/axis/clamp";
import { X_AXIS_PADDING, Y_AXIS_WIDTH } from "@/lib/ui/viz/ChartConstants";
import type {
  CategoryAxisLayout,
  CategoryAxisLayoutOptions,
  LayoutContext,
} from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisLayout.types";

/** Most height labels may take, whatever the size of the chart. */
const MAX_AXIS_HEIGHT = 160;

/** Most of the chart's height that labels may take. */
const MAX_AXIS_HEIGHT_SHARE = 1 / 3;

const MAX_WRAPPED_LINES = 3;

/** Narrowest a flat label is cut to before labels are skipped instead. */
const MIN_FLAT_LABEL_WIDTH = 48;

const AUTO_SLANT_ANGLE = -45;

type Padding = CategoryAxisLayout["padding"];

function _makeContext(
  options: Readonly<CategoryAxisLayoutOptions>,
): LayoutContext {
  const { labels, geometry, measureText } = options;
  return {
    ...options,
    widestLabel: Math.max(...labels.map(measureText)),
    maxHeight: clamp({
      value: geometry.chartHeight * MAX_AXIS_HEIGHT_SHARE,
      low: MIN_AXIS_HEIGHT,
      high: MAX_AXIS_HEIGHT,
    }),
    leftRoom: Math.min(geometry.plotLeft, Y_AXIS_WIDTH),
    minPadding: Math.min(
      X_AXIS_PADDING.left,
      Math.max(0, geometry.plotWidth) * MAX_PADDING_SHARE,
    ),
  };
}

/**
 * The widest that flat labels can be when all of them are drawn. A label at
 * the end of a point axis is centered on the end, so wide labels also need
 * wider padding, which narrows every slot. Each of the three point cases
 * assumes one of the paddings has to grow, and the tightest case holds.
 */
function _getFlatLabelRoom({
  geometry,
  labels,
  leftRoom,
  minPadding,
  slotType,
}: Readonly<LayoutContext>): number {
  const labelCount = labels.length;
  const { plotWidth } = geometry;
  if (slotType === "band" || labelCount === 1) {
    return (plotWidth - 2 * minPadding) / labelCount - LABEL_GAP;
  }
  const gaps = LABEL_GAP * (labelCount - 1);
  return Math.min(
    (plotWidth - 2 * minPadding - gaps) / (labelCount - 1),
    (plotWidth - minPadding - gaps) / (labelCount - 0.5),
    (plotWidth + leftRoom - gaps) / labelCount,
  );
}

function _getFlatPadding({
  context,
  labelWidth,
  areAllDrawn,
}: Readonly<{
  context: LayoutContext;
  labelWidth: number;
  areAllDrawn: boolean;
}>): Padding {
  const { labels, leftRoom, minPadding, slotType } = context;
  const isInsideSlot =
    labels.length === 1 || (slotType === "band" && areAllDrawn);
  return isInsideSlot
    ? { left: minPadding, right: minPadding }
    : {
        left: Math.max(minPadding, labelWidth / 2 - leftRoom),
        right: Math.max(minPadding, labelWidth / 2),
      };
}

/** Lays labels flat on one line, cutting them no narrower than `minWidth`. */
function _makeFlatLayout({
  context,
  minWidth,
}: Readonly<{
  context: LayoutContext;
  minWidth: number;
}>): CategoryAxisLayout {
  const { geometry, labels, measureText, widestLabel } = context;
  const room = _getFlatLabelRoom(context);
  const doAllFit = room >= minWidth;
  const labelWidth = doAllFit
    ? Math.min(widestLabel, room)
    : Math.min(
        minWidth,
        Math.max(0, geometry.plotWidth) * 2 * MAX_PADDING_SHARE,
      );
  const padding = _getFlatPadding({
    context,
    labelWidth,
    areAllDrawn: doAllFit,
  });
  const slotWidth = getSlotWidthFromLayoutContext({ context, padding });
  const shortenedLabels = shortenLabels({
    labels,
    maxWidths: labels.map(() => {
      return labelWidth;
    }),
    measureText,
  });
  const everyNth = doAllFit
    ? 1
    : slotWidth > 0
      ? Math.max(1, Math.ceil((labelWidth + LABEL_GAP) / slotWidth))
      : Math.max(1, labels.length);

  return {
    angle: 0,
    everyNth,
    height: MIN_AXIS_HEIGHT,
    padding,
    labels: shortenedLabels.map(({ text, isShortened }, index) => {
      return { fullText: labels[index]!, lines: [text], isShortened };
    }),
  };
}

function _wrapAllLabels({
  labels,
  maxWidth,
  maxLines,
  measureText,
}: Readonly<{
  labels: readonly string[];
  maxWidth: number;
  maxLines: number;
  measureText: (text: string) => number;
}>): string[][] | undefined {
  const fittingLabels: string[][] = [];
  const allFit = labels.every((text) => {
    const wrapped = wrapLabel({
      text,
      maxWidth,
      maxLines,
      measureText,
    });
    if (wrapped === undefined) {
      return false;
    }
    fittingLabels.push(wrapped);
    return true;
  });
  return allFit ? fittingLabels : undefined;
}

function _makeWrappedLayout(
  context: Readonly<LayoutContext>,
): CategoryAxisLayout | undefined {
  const { labels, maxHeight, measureText } = context;
  const extraLines = Math.floor(
    (maxHeight - MIN_AXIS_HEIGHT) / LABEL_LINE_HEIGHT,
  );
  const maxWidth = _getFlatLabelRoom(context);
  const maxLines = Math.min(MAX_WRAPPED_LINES, 1 + extraLines);
  if (maxWidth <= 0 || maxLines < 1) {
    return undefined;
  }
  const fittingLabels = _wrapAllLabels({
    labels,
    maxWidth,
    maxLines,
    measureText,
  });
  if (fittingLabels === undefined) {
    return undefined;
  }
  const lineCount = Math.max(
    ...fittingLabels.map((lines) => {
      return lines.length;
    }),
  );
  return {
    angle: 0,
    everyNth: 1,
    height: MIN_AXIS_HEIGHT + (lineCount - 1) * LABEL_LINE_HEIGHT,
    padding: _getFlatPadding({
      context,
      labelWidth: Math.max(...fittingLabels.flat().map(measureText)),
      areAllDrawn: true,
    }),
    labels: fittingLabels.map((lines, index) => {
      return { fullText: labels[index]!, lines, isShortened: false };
    }),
  };
}

/**
 * Decides how to draw the X axis labels of a bar, line, area, or mixed chart
 * so that none is clipped and no two overlap. Unless an angle is fixed, it
 * uses the first of these that fits: flat, wrapped, then slanted. Slanted
 * labels are shortened and skipped as far as needed. Ordered labels, such as
 * dates, stay flat and are only skipped.
 */
export function makeCategoryAxisLayoutFromLabels(
  options: Readonly<CategoryAxisLayoutOptions>,
): CategoryAxisLayout {
  const { fixedAngle, isOrdered } = options;
  const finiteFixedAngle =
    fixedAngle !== undefined && Number.isFinite(fixedAngle)
      ? fixedAngle
      : undefined;
  const context = _makeContext(options);
  const { widestLabel } = context;

  if (finiteFixedAngle !== undefined && finiteFixedAngle !== 0) {
    return makeSlantedLayoutFromContext({
      context,
      angle: clamp({ value: finiteFixedAngle, low: -90, high: 90 }),
    });
  }
  if (isOrdered || _getFlatLabelRoom(context) >= widestLabel) {
    return _makeFlatLayout({ context, minWidth: widestLabel });
  }
  if (finiteFixedAngle === 0) {
    return _makeFlatLayout({
      context,
      minWidth: Math.min(widestLabel, MIN_FLAT_LABEL_WIDTH),
    });
  }
  return (
    _makeWrappedLayout(context) ??
    makeSlantedLayoutFromContext({ context, angle: AUTO_SLANT_ANGLE })
  );
}
