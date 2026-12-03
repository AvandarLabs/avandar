import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { ByteItemShared } from "./ByteItem/ByteItemShared";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Equal Count Unequal Volume text slots. */
export const VOLUME_ITEM = "equal-count-unequal-volume";
/** Half of the literal 1 px stroke on tabs, guides, axes, and connectors. */
export const VOLUME_UNIT_HALF_STROKE = 0.5;

/** Scaled corner radius used by `CountTab` rounded rectangles. */
export type VolumeThemeMetrics = {
  tabCornerRadius: number;
};

/** Shelf alignment, strip unfolding, and total visibility at one frame. */
export type VolumeFramePose = {
  frame: number;
  groupTabX: [number, number];
  unfolding: number;
  totalVisible: boolean;
};

type VolumeDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

type VolumeSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const ALIGN_FRAMES = 36;
const UNFOLD_FRAMES = 61;
const TOTAL_FRAMES = 34;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns the scaled `CountTab` corner radius from the resolved theme. */
export function getEqualCountThemeMetrics(
  theme: ResolvedVideoTheme,
): VolumeThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    tabCornerRadius: scales.corner(ByteItemShared.TAB_CORNER),
  };
}

function _getGroupTabXAtFrame(
  groupIndex: number,
  frame: number,
  theme: ResolvedVideoTheme,
): number {
  const alignment = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 12,
    authoredFrames: ALIGN_FRAMES,
  });
  const startX = 55 + groupIndex * 18;
  return startX + (55 - startX) * alignment;
}

/** Creates a non-text neighbor identity for volume-comparison diagnostics. */
export function createVolumeNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: VOLUME_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getVolumeSlotDiagnostic(
  options: Readonly<VolumeDiagnosticOptions>,
): VolumeSlotDiagnostic | undefined {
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

function _getFramePose(
  frame: number,
  theme: ResolvedVideoTheme,
): VolumeFramePose {
  const unfolding = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 49,
    authoredFrames: UNFOLD_FRAMES,
  });
  const totalOpacity =
    frame >= 111
      ? getMotionEasingProgressFromTheme({
          theme,
          kind: "reveal",
          frame,
          startFrame: 111,
          authoredFrames: TOTAL_FRAMES,
        })
      : 0;
  return {
    frame,
    groupTabX: [
      _getGroupTabXAtFrame(0, frame, theme),
      _getGroupTabXAtFrame(1, frame, theme),
    ],
    unfolding,
    totalVisible: totalOpacity > 0,
  };
}

/**
 * Evaluates deduplicated alignment, unfolding, and total-visibility snapshots
 * across frames `0..179` for `equal-count-unequal-volume`.
 */
export function getEqualCountTimelineFromTheme(
  theme: ResolvedVideoTheme,
): VolumeFramePose[] {
  const seen = new Set<string>();
  return LOOP_FRAMES.flatMap((frame) => {
    const pose = _getFramePose(frame, theme);
    const key = `${pose.groupTabX[0]}|${pose.groupTabX[1]}|${pose.unfolding}|${pose.totalVisible}`;
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [pose];
  });
}
