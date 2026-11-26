import { prop } from "@avandar/utils";
import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COMPUTE_CONSOLIDATION_ITEM,
  createComputeNeighbor,
  getComputeSlotDiagnostic,
  type ComputeFramePose,
  type ComputeThemeMetrics,
} from "../ComputeCapacityConsolidationTextGeometry";
import {
  getComputeJobObstacles,
  getComputeLegendSwatchObstacles,
} from "./getComputeObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ComputeCapacityConsolidation.schema";

/** Shared context for building compute consolidation text slots. */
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
  obstacles: readonly StockObstacleBox[];
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
}>;

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _buildHeaderSlot(
  context: Readonly<ComputeSlotContext>,
  spec: HeaderSlotSpec,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    context.theme,
    COMPUTE_CONSOLIDATION_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    12,
    3,
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles: spec.obstacles,
    }),
    ...getComputeSlotDiagnostic({
      theme: context.theme,
      motionKinds: spec.motionKinds,
      motionNeighbor: spec.motionKinds
        ? createComputeNeighbor(base.slotId, "motion.travel.easing")
        : undefined,
    }),
  };
}

function _buildActionSlot(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, timeline, hasMovingJobs } = context;
  const actionPoses = timeline.filter((pose) => {
    return pose.actionVisible;
  });
  if (actionPoses.length === 0) {
    return [];
  }
  const actionJobs = actionPoses.flatMap((pose) => {
    return getComputeJobObstacles(pose.jobs);
  });
  return [
    _buildHeaderSlot(context, {
      fieldPath: ["decision", "actionLabel"],
      text: input.decision.actionLabel,
      x: 500,
      y: 70,
      width: 400,
      obstacles: actionJobs,
      motionKinds: hasMovingJobs ? ["reveal", "travel"] : ["reveal"],
    }),
  ];
}

function _buildHeaderSlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, timeline, hasMovingJobs } = context;
  const allJobs = timeline.flatMap((pose) => {
    return getComputeJobObstacles(pose.jobs);
  });
  return [
    _buildHeaderSlot(context, {
      fieldPath: ["windowLabel"],
      text: input.windowLabel,
      x: 55,
      y: 34,
      width: 400,
      obstacles: [],
    }),
    _buildHeaderSlot(context, {
      fieldPath: ["copy", "before"],
      text: input.copy.before,
      x: 500,
      y: 34,
      width: 400,
      obstacles: [],
    }),
    _buildHeaderSlot(context, {
      fieldPath: ["copy", "after"],
      text: input.copy.after,
      x: 500,
      y: 34,
      width: 400,
      obstacles: [],
    }),
    _buildHeaderSlot(context, {
      fieldPath: ["decision", "actorLabel"],
      text: input.decision.actorLabel,
      x: 55,
      y: 70,
      width: 350,
      obstacles: allJobs,
      motionKinds: hasMovingJobs ? ["travel"] : undefined,
    }),
    ..._buildActionSlot(context),
  ];
}

function _buildJobLegendSlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const swatches = getComputeLegendSwatchObstacles(input);
  return input.jobs.map((job, index) => {
    const legendX = 55 + (index % 4) * 215;
    const legendY = 437 + Math.floor(index / 4) * 44;
    const base = getStockLabelSlot(
      theme,
      COMPUTE_CONSOLIDATION_ITEM,
      ["jobs", index, "label"],
      job.label,
      legendX + 18,
      legendY,
      195,
      12,
      3,
    );
    return {
      ...base,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(base),
        initial: CANVAS_EDGES,
        obstacles: swatches,
      }),
    };
  });
}

function _buildOccupiedSummarySlot(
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
      ...getComputeSlotDiagnostic({
        theme,
        motionKinds: ["reveal"],
        motionNeighbor: createComputeNeighbor(
          "summary.occupied",
          "motion.reveal.easing",
        ),
      }),
    },
  ];
}

function _buildSummarySlots(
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
  return [workSlot, ..._buildOccupiedSummarySlot(context), disclaimer];
}

/** Declares header, job-legend, summary, and disclaimer text slots. */
export function getComputeChromeSlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  return [
    ..._buildHeaderSlots(context),
    ..._buildJobLegendSlots(context),
    ..._buildSummarySlots(context),
  ];
}
