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
} from "../ComputeCapacityConsolidationTextGeometry";
import {
  getComputeDynamicObstacles,
  getComputeLegendSwatchObstacles,
} from "./getComputeObstacles";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ComputeCapacityConsolidation.schema";
import type { ComputeSlotContext } from "./getComputeChromeSlots";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _buildHostLabelSlot(
  context: Readonly<ComputeSlotContext>,
  host: Readonly<Input["hosts"][number]>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { theme, hasMovingJobs } = context;
  const base = getStockLabelSlot(
    theme,
    COMPUTE_CONSOLIDATION_ITEM,
    ["hosts", index, "label"],
    host.label,
    55 + index * 215,
    386,
    180,
    12,
    3,
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getComputeSlotDiagnostic({
      theme,
      boxNeighbor: createComputeNeighbor(`hosts.${index}.bay`, "sketch.box"),
      motionKinds: hasMovingJobs ? ["travel"] : undefined,
      motionNeighbor: hasMovingJobs
        ? createComputeNeighbor(`hosts.${index}.bay`, "motion.travel.easing")
        : undefined,
    }),
  };
}

function _getCapacityDiagnostic(
  context: Readonly<ComputeSlotContext>,
  index: number,
  isEmpty: boolean,
) {
  const { input, theme, hasMovingJobs } = context;
  const kinds: ReadonlyArray<"reveal" | "travel"> = [
    ...(isEmpty ? (["reveal"] as const) : []),
    ...(hasMovingJobs ? (["travel"] as const) : []),
  ];
  return getComputeSlotDiagnostic({
    theme,
    boxNeighbor: createComputeNeighbor(`hosts.${index}.bay`, "sketch.box"),
    shapeNeighbor: input.showCapacityGuides
      ? createComputeNeighbor(`hosts.${index}.guide`, "sketch.shape")
      : undefined,
    motionKinds: kinds.length > 0 ? kinds : undefined,
    motionNeighbor:
      kinds.length > 0
        ? createComputeNeighbor(`hosts.${index}.bay`, "motion.reveal.easing")
        : undefined,
  });
}

function _buildHostCapacitySlot(
  context: Readonly<ComputeSlotContext>,
  host: Readonly<Input["hosts"][number]>,
  index: number,
  isEmpty: boolean,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const base: WrappedTextSlot = {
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
  };
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ..._getCapacityDiagnostic(context, index, isEmpty),
  };
}

function _buildHostEmptyStateSlot(
  context: Readonly<ComputeSlotContext>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { input, theme, hasMovingJobs } = context;
  const base: WrappedTextSlot = {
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
  };
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getComputeSlotDiagnostic({
      theme,
      boxNeighbor: createComputeNeighbor(`hosts.${index}.bay`, "sketch.box"),
      shapeNeighbor: input.showCapacityGuides
        ? createComputeNeighbor(`hosts.${index}.guide`, "sketch.shape")
        : undefined,
      motionKinds: hasMovingJobs ? ["reveal", "travel"] : ["reveal"],
      motionNeighbor: createComputeNeighbor(
        `hosts.${index}.emptyState`,
        "motion.reveal.easing",
      ),
    }),
  };
}

/** Declares host label, capacity readout, and optional empty-state slots. */
export function getComputeHostSlots(
  context: Readonly<ComputeSlotContext>,
): WrappedTextSlot[] {
  const { input, metrics, timeline } = context;
  const allDynamic = getComputeDynamicObstacles(input, metrics, timeline);
  const swatches = getComputeLegendSwatchObstacles(input);
  const emptyPoses = timeline.filter((pose) => {
    return pose.frame >= 108 && pose.summaryVisible;
  });
  const emptyDynamic = getComputeDynamicObstacles(input, metrics, emptyPoses);
  return input.hosts.flatMap((host, index) => {
    const isEmpty = timeline[0].bays[index].isEmpty;
    return [
      _buildHostLabelSlot(context, host, index, [...allDynamic, ...swatches]),
      _buildHostCapacitySlot(context, host, index, isEmpty, allDynamic),
      ...(isEmpty && emptyPoses.length > 0
        ? [_buildHostEmptyStateSlot(context, index, emptyDynamic)]
        : []),
    ];
  });
}
