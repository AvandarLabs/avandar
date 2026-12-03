import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createSubscriptionNeighbor,
  FILTER_SUBSCRIPTION_ITEM,
  getSubscriptionSlotDiagnostic,
  getSubscriptionViewBox,
  getSubscriptionViewTotals,
  MASK_HEIGHT,
  MASK_OFFSET_Y,
  ROW_Y_BASE,
  ROW_Y_STEP,
  TOTAL_COUNT_Y,
  TOTAL_VALUE_Y,
  type FilterSubscriptionDiagnostic,
  type SubscriptionViewBox,
} from "../FilterSubscriptionTextGeometry";
import {
  getFilterSubscriptionRecordSlots,
  getSubscriptionCardBounds,
  isSubscriptionRowExcluded,
} from "./getFilterSubscriptionRecordSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FilterSubscriptionScope.schema";

type ViewSlotsOptions = {
  input: Input;
  view: Input["views"][number];
  viewIndex: number;
  theme: ResolvedVideoTheme;
};

type TotalSlotOptions = {
  theme: ResolvedVideoTheme;
  box: SubscriptionViewBox;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  subscribed: boolean;
  allText: string;
  selectedText: string;
  y: number;
  minTopY?: number;
  diagnostic: FilterSubscriptionDiagnostic | undefined;
};

function _buildTotalSlot(options: Readonly<TotalSlotOptions>): WrappedTextSlot {
  const { theme, box, slotId, fieldPath, subscribed, allText, selectedText } =
    options;
  const envelopeTexts =
    subscribed && allText !== selectedText
      ? [allText, selectedText]
      : undefined;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      FILTER_SUBSCRIPTION_ITEM,
      fieldPath,
      subscribed ? selectedText : allText,
      box.x + 12,
      options.y,
      box.width - 24,
      12,
      3,
    ),
    slotId,
    envelopeTexts,
  };
  return {
    ...base,
    availableBounds: getSubscriptionCardBounds(
      base,
      box,
      theme,
      options.minTopY,
    ),
    ...options.diagnostic,
  };
}

function _buildViewTotalSlots(
  options: Readonly<ViewSlotsOptions>,
  box: Readonly<SubscriptionViewBox>,
  diagnostic: FilterSubscriptionDiagnostic | undefined,
): [WrappedTextSlot, WrappedTextSlot] {
  const { input, view, viewIndex, theme } = options;
  const totals = getSubscriptionViewTotals(input, view);
  const lastIndex = input.records.length - 1;
  const minTopY = isSubscriptionRowExcluded(input, view, lastIndex)
    ? ROW_Y_BASE +
      lastIndex * ROW_Y_STEP -
      MASK_OFFSET_Y +
      MASK_HEIGHT +
      BOX_HALF_STROKE
    : undefined;
  return [
    _buildTotalSlot({
      theme,
      box,
      slotId: `views.${viewIndex}.totalValue`,
      fieldPath: ["metric", "valueUnit"],
      subscribed: view.subscribed,
      allText: totals.allValueText,
      selectedText: totals.selectedValueText,
      y: TOTAL_VALUE_Y,
      minTopY,
      diagnostic,
    }),
    _buildTotalSlot({
      theme,
      box,
      slotId: `views.${viewIndex}.totalCount`,
      fieldPath: ["metric", "countUnit"],
      subscribed: view.subscribed,
      allText: totals.allCountText,
      selectedText: totals.selectedCountText,
      y: TOTAL_COUNT_Y,
      diagnostic,
    }),
  ];
}

function _buildViewLabelSlot(
  options: Readonly<ViewSlotsOptions>,
  box: Readonly<SubscriptionViewBox>,
  hasExcluded: boolean,
): WrappedTextSlot {
  const { input, view, viewIndex, theme } = options;
  const base = getStockLabelSlot(
    theme,
    FILTER_SUBSCRIPTION_ITEM,
    ["views", viewIndex, "label"],
    view.label,
    box.x + 12,
    162,
    box.width - 24,
    14,
    3,
  );
  const row0MaskTop = isSubscriptionRowExcluded(input, view, 0)
    ? ROW_Y_BASE - MASK_OFFSET_Y - BOX_HALF_STROKE
    : undefined;
  return {
    ...base,
    availableBounds: getSubscriptionCardBounds(
      base,
      box,
      theme,
      undefined,
      row0MaskTop,
    ),
    ...getSubscriptionSlotDiagnostic({
      theme,
      boxNeighbor: createSubscriptionNeighbor(
        `views.${viewIndex}.card`,
        "sketch.box",
      ),
      shapeNeighbor: createSubscriptionNeighbor(
        `views.${viewIndex}.connector`,
        "sketch.shape",
      ),
      includeReveal: hasExcluded,
    }),
  };
}

/**
 * Declares one subscription view's heading, record rows, and frame-invariant
 * total slots for `getFilterSubscriptionTextSlots`.
 */
export function getFilterSubscriptionViewSlots(
  options: Readonly<ViewSlotsOptions>,
): TextSlot[] {
  const { input, view, viewIndex, theme } = options;
  const box = getSubscriptionViewBox(input, viewIndex);
  const hasExcluded = input.records.some((_, rowIndex) => {
    return isSubscriptionRowExcluded(input, view, rowIndex);
  });
  const cardDiagnostic = getSubscriptionSlotDiagnostic({
    theme,
    boxNeighbor: createSubscriptionNeighbor(
      `views.${viewIndex}.card`,
      "sketch.box",
    ),
    includeReveal: hasExcluded,
  });
  const recordSlots = input.records.flatMap((record, rowIndex) => {
    return getFilterSubscriptionRecordSlots({
      ...options,
      box,
      record,
      rowIndex,
      diagnostic: cardDiagnostic,
    });
  });
  return [
    _buildViewLabelSlot(options, box, hasExcluded),
    ...recordSlots,
    ..._buildViewTotalSlots(options, box, cardDiagnostic),
  ];
}
