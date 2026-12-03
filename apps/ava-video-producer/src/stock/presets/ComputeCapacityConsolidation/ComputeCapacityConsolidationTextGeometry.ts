import { prop, propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  makeJobTransfersFromInput,
  type JobTransfer,
  type JobTransferPlan,
} from "./makeJobTransfersFromInput";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ComputeCapacityConsolidation.schema";

/** Stock preset identity for Compute Capacity Consolidation text slots. */
export const COMPUTE_CONSOLIDATION_ITEM = "compute-capacity-consolidation";

/** Half-width of unscaled 1 px SVG strokes in this preset. */
export const COMPUTE_UNIT_HALF_STROKE = 0.5;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Scaled stroke half-widths for host bays and capacity guides. */
export type ComputeThemeMetrics = {
  hairlineHalf: number;
  maxCapacity: number;
};

/** One job block rectangle at a single integer frame. */
export type ComputeJobBox = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
  isMoving: boolean;
}>;

/** One host bay height and fold progress at a single integer frame. */
export type ComputeHostBayState = Readonly<{
  x: number;
  capacityHeight: number;
  bayHeight: number;
  isEmpty: boolean;
  fold: number;
}>;

/** Reveal flags, host bay states, and job block boxes at one integer frame. */
export type ComputeFramePose = {
  frame: number;
  actionVisible: boolean;
  summaryVisible: boolean;
  bays: readonly ComputeHostBayState[];
  jobs: readonly ComputeJobBox[];
};

/** Geometry diagnostic fields attached to a compute consolidation text slot. */
export type ComputeSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ComputeDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

function _revealRamp(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames:
      theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel,
  });
}

function _travelRamp(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames,
  });
}

function _getTravelPoint(
  transfer: Readonly<JobTransfer>,
  distance: number,
): Readonly<{ x: number; y: number }> {
  const clamped = Math.max(0, Math.min(transfer.length, distance));
  const segments = transfer.points.slice(1).map((point, index) => {
    const prior = transfer.points[index];
    const length = Math.abs(point.x - prior.x) + Math.abs(point.y - prior.y);
    return { prior, point, length };
  });
  const matched = segments.reduce<
    Readonly<{ remaining: number; hit?: Readonly<{ x: number; y: number }> }>
  >(
    (state, segment) => {
      if (state.hit) {
        return state;
      }
      if (state.remaining <= segment.length) {
        const ratio = segment.length > 0 ? state.remaining / segment.length : 1;
        return {
          remaining: 0,
          hit: {
            x: segment.prior.x + (segment.point.x - segment.prior.x) * ratio,
            y: segment.prior.y + (segment.point.y - segment.prior.y) * ratio,
          },
        };
      }
      return { remaining: state.remaining - segment.length };
    },
    { remaining: clamped },
  );
  return matched.hit ?? transfer.points[transfer.points.length - 1];
}

function _getJobBoxAtFrame(
  plan: Readonly<JobTransferPlan>,
  theme: ResolvedVideoTheme,
  index: number,
  frame: number,
): ComputeJobBox {
  const slot = plan.slots[index];
  if (!slot.isMoving) {
    return { ...slot.initial, isMoving: false };
  }
  if (frame <= 48) {
    return {
      ...slot.initial,
      y: slot.initial.y - 160 * _travelRamp(theme, frame, 36, 12),
      isMoving: true,
    };
  }
  const order = plan.transfers.findIndex(propEq("index", index));
  const preceding = plan.transfers.slice(0, order).reduce((sum, transfer) => {
    return sum + transfer.length;
  }, 0);
  const distance =
    plan.totalLength * _travelRamp(theme, frame, 48, 60) - preceding;
  const point = _getTravelPoint(plan.transfers[order], distance);
  return {
    x: point.x,
    y: point.y,
    width: slot.initial.width,
    height: slot.initial.height,
    isMoving: true,
  };
}

/** Returns scaled stroke half-widths and maximum host capacity. */
export function getComputeThemeMetrics(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ComputeThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    maxCapacity: Math.max(...input.hosts.map(prop("capacityCpuHours"))),
  };
}

/** Creates a non-text neighbor identity for compute diagnostics. */
export function createComputeNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: COMPUTE_CONSOLIDATION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getComputeSlotDiagnostic(
  options: Readonly<ComputeDiagnosticOptions>,
): ComputeSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionKinds || motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples host bay folds and moving job block positions across 180 frames. */
export function getComputeTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  plan: Readonly<JobTransferPlan> = makeJobTransfersFromInput(input),
): ComputeFramePose[] {
  const maxCapacity = Math.max(...input.hosts.map(prop("capacityCpuHours")));
  const emptyFlags = input.hosts.map((host) => {
    return !input.jobs.some(propEq("finalHostId", host.id));
  });
  return LOOP_FRAMES.map((frame) => {
    const reveal108 = _revealRamp(theme, frame, 108);
    const bays = input.hosts.map((host, index) => {
      const capacityHeight = (host.capacityCpuHours / maxCapacity) * 110;
      const isEmpty = emptyFlags[index];
      const fold = isEmpty ? reveal108 : 0;
      return {
        x: 55 + index * 215,
        capacityHeight,
        bayHeight: capacityHeight + (8 - capacityHeight) * fold,
        isEmpty,
        fold,
      };
    });
    const jobs = input.jobs.map((_job, index) => {
      return _getJobBoxAtFrame(plan, theme, index, frame);
    });
    return {
      frame,
      actionVisible: _revealRamp(theme, frame, 24) > 0,
      summaryVisible: reveal108 > 0,
      bays,
      jobs,
    };
  });
}
