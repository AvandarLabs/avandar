import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { SOURCE_SLIDE_DELTA_Y } from "../SourceRefreshTextGeometry";
import {
  buildSourceRefreshWriteCountSlot,
  getSourceRefreshCaptionSlots,
} from "./getSourceRefreshCaptionSlots";
import { getSourceRefreshRecordSlots } from "./getSourceRefreshRecordSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StatePreservingSourceRefresh.schema";

type SourceRefreshSlotContext = {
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

function _applySourceSlideClearance(
  slots: readonly TextSlot[],
  recordCount: number,
): TextSlot[] {
  const byId = new Map(
    slots.map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  const updated = new Map(byId);
  Array.from({ length: recordCount }, (_, index) => {
    const labelSlot = byId.get(`records.${index}.label`);
    const sourceSlot = byId.get(`records.${index}.sourceLabel`);
    if (!labelSlot || !sourceSlot) {
      return;
    }
    const labelPaint = getStockTextPaint(labelSlot);
    const sourcePaint = getStockTextPaint(sourceSlot);
    if (!labelPaint || !sourcePaint) {
      return;
    }
    updated.set(
      labelSlot.slotId,
      _clampBottom(labelSlot, sourcePaint.yMin + SOURCE_SLIDE_DELTA_Y),
    );
    updated.set(
      sourceSlot.slotId,
      _clampTop(sourceSlot, labelPaint.yMax - SOURCE_SLIDE_DELTA_Y),
    );
  });
  return slots.map((slot) => {
    return updated.get(slot.slotId) ?? slot;
  });
}

function _applyWriteCountContextClearance(
  slots: readonly TextSlot[],
): TextSlot[] {
  const contextSlot = slots.find((slot) => {
    return slot.slotId === "copy.context";
  });
  const countSlot = slots.find((slot) => {
    return slot.slotId === "writeCount";
  });
  if (!contextSlot || !countSlot || contextSlot.policy === "single-line") {
    return [...slots];
  }
  const contextPaint = getStockTextPaint(contextSlot);
  const countPaint = getStockTextPaint(countSlot);
  if (!contextPaint || !countPaint) {
    return [...slots];
  }
  const overlapsX = getStockSlotLineBounds(contextSlot).some((line) => {
    return line.xMax > countPaint.xMin && line.xMin < countPaint.xMax;
  });
  if (!overlapsX) {
    return [...slots];
  }
  return slots.map((slot) => {
    if (slot.slotId === "copy.context") {
      return _clampTop(slot, countPaint.yMax);
    }
    if (slot.slotId === "writeCount") {
      return _clampBottom(slot, contextPaint.yMin);
    }
    return slot;
  });
}

function _buildRowRelations(
  input: Readonly<Input>,
  index: number,
): StockTextNeighbors[] {
  const record = input.records[index];
  const source = input.sourceRows.find(({ id }) => {
    return id === record.id;
  });
  const isChanged = source !== undefined && source.label !== record.label;
  const rightOfId = [
    `records.${index}.label`,
    ...(isChanged ? [`records.${index}.sourceLabel`] : []),
    `records.${index}.outcome`,
  ];
  return [
    { slotId: `records.${index}.id`, right: rightOfId },
    {
      slotId: `records.${index}.label`,
      left: [`records.${index}.id`],
      below: [`records.${index}.outcome`],
    },
    ...(isChanged
      ? [
          {
            slotId: `records.${index}.sourceLabel`,
            left: [`records.${index}.id`],
          },
        ]
      : []),
    {
      slotId: `records.${index}.outcome`,
      left: [`records.${index}.id`],
      above: [`records.${index}.label`],
    },
    {
      slotId: `records.${index}.status`,
      right: [`records.${index}.assignee`],
    },
    {
      slotId: `records.${index}.assignee`,
      left: [`records.${index}.status`],
    },
  ];
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const headers: StockTextNeighbors[] = [
    { slotId: "copy.before", below: ["labels.derived", "labels.human"] },
    { slotId: "copy.after", below: ["labels.derived", "labels.human"] },
    {
      slotId: "labels.derived",
      above: ["copy.before", "copy.after"],
      right: ["labels.human"],
    },
    {
      slotId: "labels.human",
      above: ["copy.before", "copy.after"],
      left: ["labels.derived"],
    },
  ];
  const rows = input.records.flatMap((_, index) => {
    return _buildRowRelations(input, index);
  });
  return [...headers, ...rows];
}

/**
 * Declares every `StatePreservingSourceRefresh` caption, header, record,
 * refreshed source label, outcome, and optional write-count slot for
 * `statePreservingSourceRefreshContract` and `StatePreservingSourceRefresh`.
 */
export function getSourceRefreshTextSlots({
  input,
  theme,
}: Readonly<SourceRefreshSlotContext>): readonly TextSlot[] {
  const rawSlots: TextSlot[] = [
    ...getSourceRefreshCaptionSlots({ input, theme }),
    ...getSourceRefreshRecordSlots({ input, theme }),
    ...(input.showWriteCount
      ? [buildSourceRefreshWriteCountSlot({ input, theme })]
      : []),
  ];
  const slideCleared = _applySourceSlideClearance(
    rawSlots,
    input.records.length,
  );
  const countCleared = _applyWriteCountContextClearance(slideCleared);
  return withStockTextClearance(countCleared, _buildRelations(input));
}
