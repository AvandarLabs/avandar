import {
  COMPUTE_UNIT_HALF_STROKE,
  type ComputeFramePose,
  type ComputeHostBayState,
  type ComputeJobBox,
  type ComputeThemeMetrics,
} from "../ComputeCapacityConsolidationTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ComputeCapacityConsolidation.schema";

/** Obstacle box tagged with rough-geometry and motion-curve provenance. */
export type ComputeObstacle = StockObstacleBox &
  Readonly<{
    kind: "box" | "shape" | "static";
    motion?: "reveal" | "travel";
  }>;

function _tag(
  box: StockObstacleBox,
  kind: ComputeObstacle["kind"],
  motion?: "reveal" | "travel",
): ComputeObstacle {
  return motion ? { ...box, kind, motion } : { ...box, kind };
}

function _getHostBayBorders(
  bay: ComputeHostBayState,
  hairlineHalf: number,
): ComputeObstacle[] {
  const top = 370 - bay.bayHeight;
  const right = bay.x + 180;
  const motion = bay.isEmpty ? "reveal" : undefined;
  const bars: readonly StockObstacleBox[] = [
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
  return bars.map((bar) => {
    return _tag(bar, "box", motion);
  });
}

function _getCapacityGuides(
  input: Readonly<Input>,
  metrics: Readonly<ComputeThemeMetrics>,
): ComputeObstacle[] {
  if (!input.showCapacityGuides) {
    return [];
  }
  const unit = COMPUTE_UNIT_HALF_STROKE;
  return input.hosts.map((host, index) => {
    const x = 55 + index * 215;
    const y = 370 - (host.capacityCpuHours / metrics.maxCapacity) * 110;
    return _tag(
      {
        xMin: x,
        xMax: x + 180,
        yMin: y - unit,
        yMax: y + unit,
      },
      "shape",
    );
  });
}

function _getLegendSwatchObstacles(input: Readonly<Input>): ComputeObstacle[] {
  return input.jobs.map((_job, index) => {
    const legendX = 55 + (index % 4) * 215;
    const legendY = 437 + Math.floor(index / 4) * 44;
    return _tag(
      {
        xMin: legendX,
        xMax: legendX + 10,
        yMin: legendY - 10,
        yMax: legendY,
      },
      "static",
    );
  });
}

function _getJobObstacles(jobs: readonly ComputeJobBox[]): ComputeObstacle[] {
  return jobs.map((job) => {
    return _tag(
      {
        xMin: job.x,
        xMax: job.x + job.width,
        yMin: job.y,
        yMax: job.y + job.height,
      },
      "static",
      job.isMoving ? "travel" : undefined,
    );
  });
}

/** Returns bay borders, capacity guides, and job blocks for a frame slice. */
export function getComputeObstacles(
  input: Readonly<Input>,
  metrics: Readonly<ComputeThemeMetrics>,
  poses: readonly ComputeFramePose[],
): ComputeObstacle[] {
  const guides = _getCapacityGuides(input, metrics);
  const swatches = _getLegendSwatchObstacles(input);
  return [
    ...guides,
    ...swatches,
    ...poses.flatMap((pose) => {
      const borders = pose.bays.flatMap((bay) => {
        return _getHostBayBorders(bay, metrics.hairlineHalf);
      });
      return [...borders, ..._getJobObstacles(pose.jobs)];
    }),
  ];
}
