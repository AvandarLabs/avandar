import {
  COMPUTE_UNIT_HALF_STROKE,
  type ComputeFramePose,
  type ComputeHostBayState,
  type ComputeJobBox,
  type ComputeThemeMetrics,
} from "../ComputeCapacityConsolidationTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ComputeCapacityConsolidation.schema";

/** Returns the four stroked border bars of one host bay rectangle. */
export function getComputeHostBayBorders(
  bay: ComputeHostBayState,
  hairlineHalf: number,
): StockObstacleBox[] {
  const top = 370 - bay.bayHeight;
  const right = bay.x + 180;
  return [
    {
      xMin: bay.x - hairlineHalf,
      xMax: right + hairlineHalf,
      yMin: top - hairlineHalf,
      yMax: top + hairlineHalf,
    },
    {
      xMin: bay.x - hairlineHalf,
      xMax: right + hairlineHalf,
      yMin: 370 - hairlineHalf,
      yMax: 370 + hairlineHalf,
    },
    {
      xMin: bay.x - hairlineHalf,
      xMax: bay.x + hairlineHalf,
      yMin: top - hairlineHalf,
      yMax: 370 + hairlineHalf,
    },
    {
      xMin: right - hairlineHalf,
      xMax: right + hairlineHalf,
      yMin: top - hairlineHalf,
      yMax: 370 + hairlineHalf,
    },
  ];
}

/** Returns optional dashed capacity guide lines across all hosts. */
export function getComputeCapacityGuides(
  input: Readonly<Input>,
  metrics: Readonly<ComputeThemeMetrics>,
): StockObstacleBox[] {
  if (!input.showCapacityGuides) {
    return [];
  }
  const unit = COMPUTE_UNIT_HALF_STROKE;
  return input.hosts.map((host, index) => {
    const x = 55 + index * 215;
    const y = 370 - (host.capacityCpuHours / metrics.maxCapacity) * 110;
    return {
      xMin: x,
      xMax: x + 180,
      yMin: y - unit,
      yMax: y + unit,
    };
  });
}

/** Returns static legend swatch boxes beside the job legend labels. */
export function getComputeLegendSwatchObstacles(
  input: Readonly<Input>,
): StockObstacleBox[] {
  return input.jobs.map((_job, index) => {
    const legendX = 55 + (index % 4) * 215;
    const legendY = 437 + Math.floor(index / 4) * 44;
    return {
      xMin: legendX,
      xMax: legendX + 10,
      yMin: legendY - 10,
      yMax: legendY,
    };
  });
}

/** Converts opaque job blocks at one pose into obstacle boxes. */
export function getComputeJobObstacles(
  jobs: readonly ComputeJobBox[],
): StockObstacleBox[] {
  return jobs.map((job) => {
    return {
      xMin: job.x,
      xMax: job.x + job.width,
      yMin: job.y,
      yMax: job.y + job.height,
    };
  });
}

/** Returns bay borders, capacity guides, and job blocks for a frame slice. */
export function getComputeDynamicObstacles(
  input: Readonly<Input>,
  metrics: Readonly<ComputeThemeMetrics>,
  poses: readonly ComputeFramePose[],
): StockObstacleBox[] {
  const guides = getComputeCapacityGuides(input, metrics);
  return [
    ...guides,
    ...poses.flatMap((pose) => {
      const borders = pose.bays.flatMap((bay) => {
        return getComputeHostBayBorders(bay, metrics.hairlineHalf);
      });
      return [...borders, ...getComputeJobObstacles(pose.jobs)];
    }),
  ];
}
