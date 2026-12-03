import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  getBoundaryThemeMetrics,
  getBoundaryTimelineFromTheme,
} from "../ProtectedWorkBoundaryTextGeometry";
import {
  getBoundaryDispositionSlot,
  getBoundaryFooterSlots,
  getBoundaryTopAndWorkerSlots,
} from "./getBoundaryFixedSlots";
import {
  getBoundaryRequestSlot,
  type BoundarySlotBuildContext,
} from "./getBoundaryRequestSlot";
import { getBoundaryScheduleSlots } from "./getBoundaryScheduleSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProtectedWorkBoundary.schema";

type SlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildSlotColumnRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return input.slots.flatMap((slot, index) => {
    const columnIds = [
      ...(input.showSlotLabels ? [`slots.${index}.label`] : []),
      `slots.${index}.kind`,
      ...(slot.workLabel !== null ? [`slots.${index}.workLabel`] : []),
    ];
    return columnIds.map((slotId, order) => {
      return {
        slotId,
        above: columnIds.slice(0, order),
        below: columnIds.slice(order + 1),
      };
    });
  });
}

function _buildGlobalRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const isDefer = input.request.placement === "defer";
  return [
    {
      slotId: "labels.unit",
      right: ["labels.example"],
      ...(isDefer ? {} : { above: ["labels.rescheduled"] }),
    },
    {
      slotId: "labels.example",
      left: ["labels.unit"],
      ...(isDefer ? {} : { above: ["labels.rescheduled"] }),
    },
    {
      slotId: "workerLabel",
      below: ["labels.protected"],
      ...(isDefer ? { right: ["labels.deferred"] } : {}),
    },
    {
      slotId: "labels.protected",
      above: ["workerLabel"],
    },
    isDefer
      ? {
          slotId: "labels.deferred",
          left: ["workerLabel"],
        }
      : {
          slotId: "labels.rescheduled",
          below: ["labels.unit", "labels.example"],
        },
    ..._buildSlotColumnRelations(input),
  ];
}

/**
 * Declares every painted text slot for `protected-work-boundary` in authored
 * viewBox coordinates, shared by Node preflight and SVG rendering.
 */
export function getProtectedWorkBoundaryTextSlots({
  input,
  theme,
}: Readonly<SlotsOptions>): TextSlot[] {
  const metrics = getBoundaryThemeMetrics(theme);
  const timeline = getBoundaryTimelineFromTheme(input, theme);
  const context: BoundarySlotBuildContext = { input, theme, timeline, metrics };
  const declared: TextSlot[] = [
    ...getBoundaryFooterSlots(context),
    ...getBoundaryTopAndWorkerSlots(context),
    ...getBoundaryScheduleSlots(context),
    getBoundaryDispositionSlot(context),
    getBoundaryRequestSlot(context),
  ];
  return [...withStockTextClearance(declared, _buildGlobalRelations(input))];
}
