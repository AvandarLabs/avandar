import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getFilterSubscriptionHeaderSlots } from "./getFilterSubscriptionHeaderSlots";
import { getFilterSubscriptionViewSlots } from "./getFilterSubscriptionViewSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FilterSubscriptionScope.schema";

type FilterSubscriptionSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _clampBottom(slot: TextSlot, limitY: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const top = slot.availableBounds.y;
  const bottom = Math.min(top + slot.availableBounds.height, limitY);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      height: Math.max(0.01, bottom - top),
    },
  };
}

function _clampTop(slot: TextSlot, limitY: number): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const bottom = slot.availableBounds.y + slot.availableBounds.height;
  const top = Math.max(slot.availableBounds.y, limitY);
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      y: top,
      height: Math.max(0.01, bottom - top),
    },
  };
}

function _clampVertical2D(
  byId: Map<string, TextSlot>,
  upperId: string,
  lowerId: string,
): void {
  const upper = byId.get(upperId);
  const lower = byId.get(lowerId);
  if (!upper || !lower) {
    return;
  }
  const upperPaint = getStockTextPaint(upper);
  const lowerPaint = getStockTextPaint(lower);
  if (!upperPaint || !lowerPaint) {
    return;
  }
  const upperLines =
    upper.policy === "single-line"
      ? [upperPaint]
      : getStockSlotLineBounds(upper);
  const overlapsX = upperLines.some((line) => {
    return line.xMax > lowerPaint.xMin && line.xMin < lowerPaint.xMax;
  });
  if (!overlapsX) {
    return;
  }
  byId.set(upperId, _clampBottom(upper, lowerPaint.yMin));
  byId.set(lowerId, _clampTop(lower, upperPaint.yMax));
}

function _applyHeader2DClearances(slots: readonly TextSlot[]): TextSlot[] {
  const byId = new Map(
    slots.map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  _clampVertical2D(byId, "copy.context", "copy.source");
  _clampVertical2D(byId, "copy.context", "copy.result");
  _clampVertical2D(byId, "copy.context", "metric.valueLabel");
  _clampVertical2D(byId, "copy.result", "metric.valueLabel");
  return slots.map((slot) => {
    return byId.get(slot.slotId) ?? slot;
  });
}

function _buildViewRelations(
  input: Readonly<Input>,
  viewIndex: number,
): StockTextNeighbors[] {
  const prefix = `views.${viewIndex}`;
  const labelId = `${prefix}.label`;
  const totalValueId = `${prefix}.totalValue`;
  const totalCountId = `${prefix}.totalCount`;
  const categoryIds = input.records.map((_, rowIndex) => {
    return `${prefix}.records.${rowIndex}.category`;
  });
  const indexIds = input.records.map((_, rowIndex) => {
    return `${prefix}.records.${rowIndex}.index`;
  });
  const verticalChain = [
    labelId,
    ...input.records.flatMap((_, rowIndex) => {
      return [categoryIds[rowIndex], `${prefix}.records.${rowIndex}.value`];
    }),
    totalValueId,
    totalCountId,
  ];
  const chainRelations = verticalChain.map((slotId, chainIndex) => {
    const rowIndex = categoryIds.indexOf(slotId);
    return {
      slotId,
      above: verticalChain.slice(0, chainIndex),
      below: verticalChain.slice(chainIndex + 1),
      ...(rowIndex >= 0 ? { left: [indexIds[rowIndex]] } : {}),
    };
  });
  const indexRelations = indexIds.map((slotId, rowIndex) => {
    return {
      slotId,
      above: [labelId, ...indexIds.slice(0, rowIndex)],
      below: [...indexIds.slice(rowIndex + 1), totalValueId, totalCountId],
      right: [categoryIds[rowIndex]],
    };
  });
  return [...chainRelations, ...indexRelations];
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const topRow: StockTextNeighbors[] = [
    { slotId: "copy.source", right: ["copy.result"] },
    { slotId: "copy.result", left: ["copy.source"] },
  ];
  const views = input.views.flatMap((_, viewIndex) => {
    return _buildViewRelations(input, viewIndex);
  });
  return [...topRow, ...views];
}

/**
 * Declares every `FilterSubscriptionScope` header, metric label, filter
 * socket category, and per-view heading, record row, and total slot for
 * `filterSubscriptionScopeContract` and `FilterSubscriptionScope`.
 */
export function getFilterSubscriptionTextSlots({
  input,
  theme,
}: Readonly<FilterSubscriptionSlotContext>): readonly TextSlot[] {
  const rawSlots: TextSlot[] = [
    ...getFilterSubscriptionHeaderSlots({ input, theme }),
    ...input.views.flatMap((view, viewIndex) => {
      return getFilterSubscriptionViewSlots({ input, view, viewIndex, theme });
    }),
  ];
  const headerCleared = _applyHeader2DClearances(rawSlots);
  return withStockTextClearance(headerCleared, _buildRelations(input));
}
