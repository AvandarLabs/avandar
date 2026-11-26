import { prop } from "@avandar/utils";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COMPUTE_CONSOLIDATION_ITEM,
  type ComputeFramePose,
  type ComputeThemeMetrics,
} from "../ComputeCapacityConsolidationTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ComputeCapacityConsolidation.schema";

/** Shared context for creating compute consolidation text slots. */
export type ComputeSlotContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<ComputeThemeMetrics>;
  timeline: readonly ComputeFramePose[];
  hasMovingJobs: boolean;
};

type HeaderSlotSpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
}>;

function _createHeaderSlot(
  theme: ResolvedVideoTheme,
  spec: HeaderSlotSpec,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      COMPUTE_CONSOLIDATION_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      12,
      3,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createActionSlot(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const hasAction = context.timeline.some((pose) => {
    return pose.actionVisible;
  });
  if (!hasAction) {
    return [];
  }
  return [
    _createHeaderSlot(context.theme, {
      fieldPath: ["decision", "actionLabel"],
      text: context.input.decision.actionLabel,
      x: 500,
      y: 70,
      width: 400,
    }),
  ];
}

function _createHeaderSlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return [
    _createHeaderSlot(theme, {
      fieldPath: ["windowLabel"],
      text: input.windowLabel,
      x: 55,
      y: 34,
      width: 400,
    }),
    _createHeaderSlot(theme, {
      fieldPath: ["copy", "before"],
      text: input.copy.before,
      x: 500,
      y: 34,
      width: 400,
    }),
    _createHeaderSlot(theme, {
      fieldPath: ["copy", "after"],
      text: input.copy.after,
      x: 500,
      y: 34,
      width: 400,
    }),
    _createHeaderSlot(theme, {
      fieldPath: ["decision", "actorLabel"],
      text: input.decision.actorLabel,
      x: 55,
      y: 70,
      width: 350,
    }),
    ..._createActionSlot(context),
  ];
}

function _createJobLegendSlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return input.jobs.map((job, index) => {
    const legendX = 55 + (index % 4) * 215;
    const legendY = 437 + Math.floor(index / 4) * 44;
    return {
      ...getStockLabelSlot(
        theme,
        COMPUTE_CONSOLIDATION_ITEM,
        ["jobs", index, "label"],
        job.label,
        legendX + 18,
        legendY,
        195,
        12,
        3,
      ),
      availableBounds: STOCK_TEXT_CANVAS,
    };
  });
}

function _createOccupiedSummarySlot(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline } = context;
  const hasSummary = timeline.some((pose) => {
    return pose.summaryVisible;
  });
  if (!hasSummary) {
    return [];
  }
  const occupied = new Set(input.jobs.map(prop("finalHostId"))).size;
  return [
    {
      ...getStockLabelSlot(
        theme,
        COMPUTE_CONSOLIDATION_ITEM,
        ["copy", "occupied"],
        `${input.copy.occupied}: ${occupied} · ${input.copy[input.emptyHostState]}: ${input.hosts.length - occupied}`,
        500,
        532,
        410,
        12,
        4,
      ),
      slotId: "summary.occupied",
      availableBounds: STOCK_TEXT_CANVAS,
    },
  ];
}

function _createSummarySlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const total = input.jobs.reduce((sum, job) => {
    return sum + job.cpuHours;
  }, 0);
  const workSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      COMPUTE_CONSOLIDATION_ITEM,
      ["copy", "work"],
      `${input.copy.work}: ${total} ${input.copy.unit}`,
      55,
      532,
      425,
      12,
      3,
    ),
    slotId: "summary.work",
    availableBounds: STOCK_TEXT_CANVAS,
  };
  const disclaimer: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      COMPUTE_CONSOLIDATION_ITEM,
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      55,
      592,
      850,
      12,
      1,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
  return [workSlot, ..._createOccupiedSummarySlot(context), disclaimer];
}

/** Declares header, job-legend, summary, and disclaimer text slots. */
export function getComputeChromeSlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  return [
    ..._createHeaderSlots(context),
    ..._createJobLegendSlots(context),
    ..._createSummarySlots(context),
  ];
}
