import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import { COMPUTE_CONSOLIDATION_ITEM } from "../ComputeCapacityConsolidationTextGeometry";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ComputeCapacityConsolidation.schema";
import type { ComputeSlotContext } from "./getComputeChromeSlots";

function _createHostLabelSlot(
  context: Readonly<ComputeSlotContext>,
  host: Readonly<Input["hosts"][number]>,
  index: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      context.theme,
      COMPUTE_CONSOLIDATION_ITEM,
      ["hosts", index, "label"],
      host.label,
      55 + index * 215,
      386,
      180,
      12,
      3,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createHostCapacitySlot(
  context: Readonly<ComputeSlotContext>,
  host: Readonly<Input["hosts"][number]>,
  index: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      context.theme,
      COMPUTE_CONSOLIDATION_ITEM,
      ["hosts", index, "capacityCpuHours"],
      String(host.capacityCpuHours),
      165 + index * 215,
      366,
      65,
      12,
      2,
    ),
    slotId: `hosts.${index}.capacity`,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createHostEmptyStateSlot(
  context: Readonly<ComputeSlotContext>,
  index: number,
): WrappedTextSlot {
  const { input, theme } = context;
  return {
    ...getStockLabelSlot(
      theme,
      COMPUTE_CONSOLIDATION_ITEM,
      ["copy", input.emptyHostState],
      input.copy[input.emptyHostState],
      55 + index * 215,
      285,
      180,
      12,
      4,
    ),
    slotId: `hosts.${index}.emptyState`,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/** Declares host label, capacity readout, and optional empty-state slots. */
export function getComputeHostSlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, timeline } = context;
  const hasEmptyPose = timeline.some((pose) => {
    return pose.frame >= 108 && pose.summaryVisible;
  });
  return input.hosts.flatMap((host, index) => {
    const isEmpty = timeline[0].bays[index].isEmpty;
    return [
      _createHostLabelSlot(context, host, index),
      _createHostCapacitySlot(context, host, index),
      ...(isEmpty && hasEmptyPose
        ? [_createHostEmptyStateSlot(context, index)]
        : []),
    ];
  });
}
