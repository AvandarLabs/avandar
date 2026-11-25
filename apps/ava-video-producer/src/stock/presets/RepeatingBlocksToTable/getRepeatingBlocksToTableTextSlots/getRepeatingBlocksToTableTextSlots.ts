import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  BLOCKS_UNIT_HALF_STROKE,
  createBlocksBounds,
  doBlocksIntervalsOverlap,
  getBlocksSourceAndResultCoexist,
  getBlocksThemeMetrics,
  getBlocksVerticalBands,
  type BlocksLineBand,
} from "../RepeatingBlocksTextGeometry";
import { getBlocksCellSlots } from "./getBlocksCellSlots";
import { getBlocksHeaderSlots } from "./getBlocksHeaderSlots";
import { getBlocksIdentitySlots } from "./getBlocksIdentitySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";

function _applyCoexistingSourceResultClearance(
  slots: readonly TextSlot[],
  sourceIdentityIds: readonly string[],
): TextSlot[] {
  const sourceIdSet = new Set(sourceIdentityIds);
  const resultSlot = slots.find((slot) => {
    return slot.slotId === "copy.result";
  });
  const resultBands = resultSlot ? getBlocksVerticalBands(resultSlot) : [];
  const sourceBands = slots
    .filter((slot) => {
      return sourceIdSet.has(slot.slotId);
    })
    .flatMap((slot) => {
      return getBlocksVerticalBands(slot);
    });
  return slots.map((slot) => {
    if (!slot.availableBounds) {
      return slot;
    }
    if (slot.slotId === "copy.result") {
      return _clampSlotAgainstBands(slot, sourceBands, "below-source");
    }
    if (sourceIdSet.has(slot.slotId)) {
      return _clampSlotAgainstBands(slot, resultBands, "above-result");
    }
    return slot;
  });
}

function _clampSlotAgainstBands(
  slot: TextSlot,
  otherBands: readonly BlocksLineBand[],
  mode: "below-source" | "above-result",
): TextSlot {
  const bounds = slot.availableBounds;
  const ownBands = getBlocksVerticalBands(slot);
  if (!bounds || ownBands.length === 0 || otherBands.length === 0) {
    return slot;
  }
  const hitBand = otherBands.find((other) => {
    return ownBands.some((own) => {
      return (
        doBlocksIntervalsOverlap(own.xMin, own.xMax, other.xMin, other.xMax) &&
        doBlocksIntervalsOverlap(own.yMin, own.yMax, other.yMin, other.yMax)
      );
    });
  });
  if (!hitBand) {
    return slot;
  }
  const right = bounds.x + bounds.width;
  const bottom = bounds.y + bounds.height;
  return {
    ...slot,
    availableBounds: createBlocksBounds({
      left: bounds.x,
      top:
        mode === "below-source" ? Math.max(bounds.y, hitBand.yMax) : bounds.y,
      right,
      bottom: mode === "above-result" ? Math.min(bottom, hitBand.yMin) : bottom,
    }),
  };
}

function _doesSlotOverlapSourceRuleX(
  slot: TextSlot,
  input: Readonly<Input>,
): boolean {
  const ownBands = getBlocksVerticalBands(slot);
  return input.blocks.some((_block, index) => {
    const ruleLeft = 52 + index * 294;
    return ownBands.some((band) => {
      return doBlocksIntervalsOverlap(
        band.xMin,
        band.xMax,
        ruleLeft,
        ruleLeft + 268,
      );
    });
  });
}

function _clampSlotAgainstSourceRule(
  slot: TextSlot,
  input: Readonly<Input>,
): TextSlot {
  const bounds = slot.availableBounds;
  if (!bounds || !_doesSlotOverlapSourceRuleX(slot, input)) {
    return slot;
  }
  const right = bounds.x + bounds.width;
  const bottom = bounds.y + bounds.height;
  if (slot.slotId === "copy.result") {
    return {
      ...slot,
      availableBounds: createBlocksBounds({
        left: bounds.x,
        top: bounds.y,
        right,
        bottom: Math.min(bottom, 172 - BLOCKS_UNIT_HALF_STROKE),
      }),
    };
  }
  if (slot.slotId.startsWith("fields.")) {
    return {
      ...slot,
      availableBounds: createBlocksBounds({
        left: bounds.x,
        top: Math.max(bounds.y, 172 + BLOCKS_UNIT_HALF_STROKE),
        right,
        bottom,
      }),
    };
  }
  return slot;
}

function _applyCoexistingSourceRuleClearance(
  slots: readonly TextSlot[],
  input: Readonly<Input>,
): TextSlot[] {
  return slots.map((slot) => {
    return _clampSlotAgainstSourceRule(slot, input);
  });
}

/**
 * Declares every painted text slot for `repeating-blocks-to-table` across
 * source, sliding, and table-settled poses.
 *
 * Consumed by `repeatingBlocksToTableContract` for Node preflight and checked
 * SVG rendering.
 */
export function getRepeatingBlocksToTableTextSlots(
  options: Readonly<{ input: Input; theme: ResolvedVideoTheme }>,
): TextSlot[] {
  const { input, theme } = options;
  const metrics = getBlocksThemeMetrics(theme);
  const headerSlots = getBlocksHeaderSlots(input, theme);
  const sourcePaint = getStockTextPaint(headerSlots[1]);
  const sourceCopyBottom = sourcePaint ? sourcePaint.yMax : 0;
  const identitySlots = getBlocksIdentitySlots(input, theme, sourceCopyBottom);
  const sourceIdentityIds = identitySlots
    .filter((slot) => {
      return (
        slot.slotId.endsWith(".sourceHeading") ||
        slot.slotId.endsWith(".sourceNumber")
      );
    })
    .map((slot) => {
      return slot.slotId;
    });
  const relations: StockTextNeighbors[] = [
    { slotId: "copy.source", below: sourceIdentityIds },
  ];
  const clearedTop = [
    ...withStockTextClearance([...headerSlots, ...identitySlots], relations),
  ];
  const crossChecked = getBlocksSourceAndResultCoexist(theme)
    ? _applyCoexistingSourceRuleClearance(
        _applyCoexistingSourceResultClearance(clearedTop, sourceIdentityIds),
        input,
      )
    : clearedTop;
  return [...crossChecked, ...getBlocksCellSlots(input, theme, metrics)];
}
