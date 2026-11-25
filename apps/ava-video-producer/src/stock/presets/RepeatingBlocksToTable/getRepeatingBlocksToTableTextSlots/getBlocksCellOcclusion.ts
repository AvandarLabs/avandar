import { getMotionEasingProgressFromTheme } from "../../../primitives/getMotionEasingProgressFromTheme";
import {
  BLOCKS_CELL_HEIGHT,
  BLOCKS_UNIT_HALF_STROKE,
  getBlocksCellPoseFromTheme,
  type BlocksCellPose,
  type BlocksLineBand,
} from "../RepeatingBlocksTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../RepeatingBlocksToTable.schema";

const SAMPLE_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Excess penetration across four edges from frame-local card checks. */
export type BlocksEdgeExcess = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Snapshot of all transfer cell poses at one visible loop frame. */
export type BlocksCellFrameSnapshot = {
  poses: BlocksCellPose[];
};

const ZERO_EXCESS: BlocksEdgeExcess = { left: 0, top: 0, right: 0, bottom: 0 };

function _overlaps(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return endA > startB && startA < endB;
}

/** Collects deduplicated visible cell snapshots across the 180-frame loop. */
export function getBlocksCellFrameSnapshots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): BlocksCellFrameSnapshot[] {
  const revealDuration =
    theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel;
  const seen = new Set<string>();
  return SAMPLE_FRAMES.flatMap((frame) => {
    const visible =
      getMotionEasingProgressFromTheme({
        theme,
        kind: "reveal",
        frame,
        startFrame: 0,
        authoredFrames: revealDuration,
      }) > 0;
    if (!visible) {
      return [];
    }
    const poses = input.blocks.flatMap((_block, blockIndex) => {
      return input.fields.map((_field, fieldIndex) => {
        return getBlocksCellPoseFromTheme(
          input,
          theme,
          blockIndex,
          fieldIndex,
          frame,
        );
      });
    });
    const key = poses
      .map((pose) => {
        return `${pose.x}:${pose.y}:${pose.width}`;
      })
      .join("|");
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [{ poses }];
  });
}

function _getCoverExcessForBand(
  band: BlocksLineBand,
  pose: Readonly<BlocksCellPose>,
  later: Readonly<BlocksCellPose>,
): BlocksEdgeExcess {
  const coverLeft = later.x - BLOCKS_UNIT_HALF_STROKE;
  const coverRight = later.x + later.width + BLOCKS_UNIT_HALF_STROKE;
  const coverTop = later.y - 44 - BLOCKS_UNIT_HALF_STROKE;
  const coverBottom =
    later.y - 44 + BLOCKS_CELL_HEIGHT + BLOCKS_UNIT_HALF_STROKE;
  if (
    !_overlaps(band.xMin, band.xMax, coverLeft, coverRight) ||
    !_overlaps(band.yMin, band.yMax, coverTop, coverBottom)
  ) {
    return ZERO_EXCESS;
  }
  if (pose.x < later.x) {
    return { ...ZERO_EXCESS, right: Math.max(0, band.xMax - coverLeft) };
  }
  if (pose.x > later.x) {
    return { ...ZERO_EXCESS, left: Math.max(0, coverRight - band.xMin) };
  }
  if (pose.y <= later.y) {
    return { ...ZERO_EXCESS, bottom: Math.max(0, band.yMax - coverTop) };
  }
  return { ...ZERO_EXCESS, top: Math.max(0, coverBottom - band.yMin) };
}

/**
 * Computes maximum occlusion excess caused by later-painted opaque transfer
 * cells overlapping an earlier cell's text bands at one frame.
 */
export function getBlocksCardCoverExcess(
  bands: readonly BlocksLineBand[],
  cellOrder: number,
  poses: readonly BlocksCellPose[],
): BlocksEdgeExcess {
  const pose = poses[cellOrder];
  const laterPoses = poses.slice(cellOrder + 1);
  return laterPoses.reduce<BlocksEdgeExcess>(
    (current, later) => {
      return bands.reduce<BlocksEdgeExcess>((updated, band) => {
        const excess = _getCoverExcessForBand(band, pose, later);
        return {
          left: Math.max(updated.left, excess.left),
          top: Math.max(updated.top, excess.top),
          right: Math.max(updated.right, excess.right),
          bottom: Math.max(updated.bottom, excess.bottom),
        };
      }, current);
    },
    { left: 0, top: 0, right: 0, bottom: 0 },
  );
}
