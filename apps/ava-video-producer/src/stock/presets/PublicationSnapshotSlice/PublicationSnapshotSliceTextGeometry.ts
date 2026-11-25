import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PublicationSnapshotSlice.schema";

/** Stock preset identity for Publication Snapshot Slice text slots. */
export const SNAPSHOT_ITEM = "publication-snapshot-slice";
/** Half of the literal 1 px stroke on PublishedSnapshotFrame. */
export const SNAPSHOT_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and frame corner radius from the theme. */
export type SnapshotThemeMetrics = {
  hairlineHalf: number;
  defaultHalf: number;
  emphasisHalf: number;
  cellCornerRadius: number;
};

/** Complete visibility and animated y state at one loop frame. */
export type SnapshotFramePose = {
  frame: number;
  rootVisible: boolean;
  frameVisible: boolean;
  publicationLabelVisible: boolean;
  snapshotHeadingsVisible: boolean;
  snapshotHeadingY: number;
  editTargetPreVisible: boolean;
  editTargetPostVisible: boolean;
  underlineProgress: number;
  selectedRowVisible: boolean[];
  selectedRowY: number[];
  selectedRowGuideVisible: boolean[];
  selectedRowGuideY: number[];
  maxCellHalfStroke: number;
};

type SnapshotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

type SnapshotSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-widths and snapshot frame corner radius. */
export function getSnapshotThemeMetrics(
  theme: ResolvedVideoTheme,
): SnapshotThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    cellCornerRadius: scales.corner(theme.semantic.corner.cell),
  };
}

/** Creates a non-text neighbor identity for snapshot-slice diagnostics. */
export function createSnapshotNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SNAPSHOT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getSnapshotSlotDiagnostic(
  options: Readonly<SnapshotDiagnosticOptions>,
): SnapshotSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionNeighbor,
    motionKinds = ["travel", "reveal"],
  } = options;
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

function _getReveal(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames,
  });
}

function _getUnscaledTravel(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  unscaledFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames: unscaledFrames * theme.semantic.motion.tempo,
  });
}

function _getSelectedRowStates(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
): Pick<
  SnapshotFramePose,
  | "selectedRowVisible"
  | "selectedRowY"
  | "selectedRowGuideVisible"
  | "selectedRowGuideY"
> {
  const rowCount = input.selection.rowIds.length;
  const duration = 36 / rowCount;
  const rows = input.selection.rowIds.map((_rowId, selectedRow) => {
    const departure = 56 + (rowCount - 1 - selectedRow) * duration;
    const progress = _getUnscaledTravel(theme, frame, departure, duration - 1);
    const enter = _getReveal(theme, frame, departure, 1);
    const leave = _getReveal(theme, frame, departure + duration - 1, 1);
    return {
      visible: enter > 0,
      cellY: 204 + (240 + selectedRow * 72 - 204) * progress,
      guideVisible: enter * (1 - leave) > 0,
      guideY: 240 + (276 + selectedRow * 72 - 240) * progress,
    };
  });
  return {
    selectedRowVisible: rows.map((row) => {
      return row.visible;
    }),
    selectedRowY: rows.map((row) => {
      return row.cellY;
    }),
    selectedRowGuideVisible: rows.map((row) => {
      return row.guideVisible;
    }),
    selectedRowGuideY: rows.map((row) => {
      return row.guideY;
    }),
  };
}

function _getMaxCellHalfStroke(
  theme: ResolvedVideoTheme,
  metrics: Readonly<SnapshotThemeMetrics>,
  frame: number,
): number {
  const { motion } = theme.semantic;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const progress = _getReveal(
    theme,
    frame,
    13 + 0 * scaleStagger(motion.stagger.list),
    22,
  );
  return Math.max(
    metrics.hairlineHalf,
    metrics.hairlineHalf +
      (metrics.defaultHalf - metrics.hairlineHalf) * progress,
  );
}

function _getFramePose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<SnapshotThemeMetrics>,
  frame: number,
): SnapshotFramePose {
  const { motion } = theme.semantic;
  const revealDuration = motion.reveal.duration ?? motion.panel;
  const rootVisible = _getReveal(theme, frame, 0, revealDuration) > 0;
  const frameVisible = rootVisible && _getReveal(theme, frame, 56, 39) > 0;
  const headingTravel = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 92,
    authoredFrames: 3,
  });
  return {
    frame,
    rootVisible,
    frameVisible,
    publicationLabelVisible:
      frameVisible && _getReveal(theme, frame, 95, motion.press) > 0,
    snapshotHeadingsVisible: rootVisible && _getReveal(theme, frame, 56, 1) > 0,
    snapshotHeadingY: 156 + 20 * headingTravel,
    editTargetPreVisible:
      rootVisible && frame < 117 && 1 - _getReveal(theme, frame, 96, 14) > 0,
    editTargetPostVisible:
      rootVisible &&
      frame >= 117 &&
      _getReveal(theme, frame, 117, revealDuration) > 0,
    underlineProgress: frame >= 117 ? _getReveal(theme, frame, 117, 22) : 0,
    ..._getSelectedRowStates(input, theme, frame),
    maxCellHalfStroke: _getMaxCellHalfStroke(theme, metrics, frame),
  };
}

function _buildPoseKey(pose: Readonly<SnapshotFramePose>): string {
  return JSON.stringify([
    pose.rootVisible,
    pose.frameVisible,
    pose.publicationLabelVisible,
    pose.snapshotHeadingsVisible,
    pose.snapshotHeadingY,
    pose.editTargetPreVisible,
    pose.editTargetPostVisible,
    pose.underlineProgress,
    pose.selectedRowVisible,
    pose.selectedRowY,
    pose.selectedRowGuideVisible,
    pose.selectedRowGuideY,
  ]);
}

/**
 * Evaluates deduplicated visibility, row-copy descent, heading travel, and
 * write-cue states across frames `0..179` for `publication-snapshot-slice`.
 */
export function getSnapshotTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SnapshotFramePose[] {
  const metrics = getSnapshotThemeMetrics(theme);
  const seen = new Set<string>();
  return LOOP_FRAMES.flatMap((frame) => {
    const pose = _getFramePose(input, theme, metrics, frame);
    const key = _buildPoseKey(pose);
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [pose];
  });
}
