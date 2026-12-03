import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  FILTER_SUBSCRIPTION_ITEM,
  MASK_HEIGHT,
  MASK_OFFSET_Y,
  ROW_Y_BASE,
  ROW_Y_STEP,
  VIEW_CARD_HEIGHT,
  VIEW_CARD_Y,
  type FilterSubscriptionDiagnostic,
  type SubscriptionViewBox,
} from "../FilterSubscriptionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FilterSubscriptionScope.schema";

type RecordRowOptions = {
  input: Input;
  view: Input["views"][number];
  viewIndex: number;
  box: SubscriptionViewBox;
  record: Input["records"][number];
  rowIndex: number;
  theme: ResolvedVideoTheme;
  diagnostic: FilterSubscriptionDiagnostic | undefined;
};

/** Returns whether one record row is excluded in the given view. */
export function isSubscriptionRowExcluded(
  input: Readonly<Input>,
  view: Input["views"][number],
  rowIndex: number,
): boolean {
  const record = input.records[rowIndex];
  return (
    view.subscribed &&
    record !== undefined &&
    record.category !== input.selectedCategory
  );
}

/**
 * Returns the inner view-card rectangle for one text slot with additive
 * rounded-corner insets and optional vertical mask bounds.
 */
export function getSubscriptionCardBounds(
  slot: TextSlot,
  box: Readonly<SubscriptionViewBox>,
  theme: ResolvedVideoTheme,
  minTopY?: number,
  maxBottomY?: number,
): StockTextRectangle {
  const radius = theme.semantic.corner.card * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: box.width,
    height: VIEW_CARD_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: VIEW_CARD_Y,
  });
  const left = box.x + BOX_HALF_STROKE + inset;
  const right = box.x + box.width - BOX_HALF_STROKE - inset;
  const top = Math.max(VIEW_CARD_Y + BOX_HALF_STROKE, minTopY ?? VIEW_CARD_Y);
  const bottom = Math.min(
    VIEW_CARD_Y + VIEW_CARD_HEIGHT - BOX_HALF_STROKE,
    maxBottomY ?? VIEW_CARD_Y + VIEW_CARD_HEIGHT,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _getAdjacentMaskBounds(
  input: Readonly<Input>,
  view: Input["views"][number],
  rowIndex: number,
): { minTopY: number | undefined; maxBottomY: number | undefined } {
  const minTopY =
    rowIndex > 0 && isSubscriptionRowExcluded(input, view, rowIndex - 1)
      ? ROW_Y_BASE +
        (rowIndex - 1) * ROW_Y_STEP -
        MASK_OFFSET_Y +
        MASK_HEIGHT +
        BOX_HALF_STROKE
      : undefined;
  const maxBottomY =
    rowIndex + 1 < input.records.length &&
    isSubscriptionRowExcluded(input, view, rowIndex + 1)
      ? ROW_Y_BASE +
        (rowIndex + 1) * ROW_Y_STEP -
        MASK_OFFSET_Y -
        BOX_HALF_STROKE
      : undefined;
  return { minTopY, maxBottomY };
}

function _buildRecordBaseSlots(
  options: Readonly<RecordRowOptions>,
  y: number,
): [TextSlot, TextSlot, TextSlot] {
  const { viewIndex, box, record, rowIndex, theme } = options;
  const indexBase = getStockRawSlot(theme, {
    item: FILTER_SUBSCRIPTION_ITEM,
    slotId: `views.${viewIndex}.records.${rowIndex}.index`,
    fieldPath: ["records", rowIndex],
    text: String(rowIndex + 1),
    x: box.x + 9,
    y,
    width: box.width - 9,
    roleName: "data",
    inheritedFamily: true,
  });
  const categoryBase = getLiteralDataTextSlot({
    theme,
    item: FILTER_SUBSCRIPTION_ITEM,
    slotId: `views.${viewIndex}.records.${rowIndex}.category`,
    fieldPath: ["records", rowIndex, "category"],
    text: record.category,
    x: box.x + 30,
    y,
    width: box.width - 30,
  });
  const valueBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      FILTER_SUBSCRIPTION_ITEM,
      ["records", rowIndex, "value"],
      String(record.value),
      box.x + 30,
      y + 18,
      box.width - 42,
      12,
      2,
    ),
    slotId: `views.${viewIndex}.records.${rowIndex}.value`,
  };
  return [indexBase, categoryBase, valueBase];
}

/**
 * Declares `views.<v>.records.<r>.{index,category,value}` slots for one row in
 * `getFilterSubscriptionViewSlots`.
 */
export function getFilterSubscriptionRecordSlots(
  options: Readonly<RecordRowOptions>,
): TextSlot[] {
  const { input, view, box, rowIndex, theme, diagnostic } = options;
  const y = ROW_Y_BASE + rowIndex * ROW_Y_STEP;
  const { minTopY, maxBottomY } = _getAdjacentMaskBounds(input, view, rowIndex);
  const [indexBase, categoryBase, valueBase] = _buildRecordBaseSlots(
    options,
    y,
  );
  return [
    {
      ...indexBase,
      availableBounds: getSubscriptionCardBounds(
        indexBase,
        box,
        theme,
        minTopY,
        maxBottomY,
      ),
      ...diagnostic,
    },
    {
      ...categoryBase,
      availableBounds: getSubscriptionCardBounds(
        categoryBase,
        box,
        theme,
        minTopY,
      ),
      ...diagnostic,
    },
    {
      ...valueBase,
      availableBounds: getSubscriptionCardBounds(
        valueBase,
        box,
        theme,
        undefined,
        maxBottomY,
      ),
      ...diagnostic,
    },
  ];
}
