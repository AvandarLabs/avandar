import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SharedJigPreparation.schema";

/** Stock preset identity for Shared Jig Preparation text slots. */
export const SHARED_JIG_ITEM = "shared-jig-preparation";

/** Scaled stroke half-widths for Shared Jig Preparation shapes. */
export type JigThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  stationPersonHalf: number;
  makerPersonHalf: number;
};

/** Animated guide, station, and cutting-tool state at one loop frame. */
export type JigFramePose = {
  frame: number;
  centers: readonly number[];
  guideX: number;
  guideY: number;
  formed: number;
  activeIndex: number;
  toolX: number;
  toolY: number;
};

type JigDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type JigSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mixValue(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _getTravel(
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

function _getToolPoint(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  formed: number,
): { toolX: number; toolY: number } {
  if (input.guide.pattern === "two-holes") {
    const step = _getTravel(theme, frame, 32, theme.semantic.motion.press);
    return { toolX: _mixValue(step, 110, 150), toolY: 382 };
  }
  return { toolX: 80 + 22 * formed, toolY: 350 + 22 * formed };
}

function _createPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  centers: readonly number[],
  frame: number,
): JigFramePose {
  const duration = 73 / input.collaborators.length;
  const rawIndex = Math.min(
    input.collaborators.length - 1,
    Math.max(0, Math.floor((frame - 49) / duration)),
  );
  const previousX = rawIndex === 0 ? 80 : centers[rawIndex - 1] - 50;
  const arriving = _getTravel(
    theme,
    frame,
    49 + rawIndex * duration,
    duration * 0.4 * theme.semantic.motion.tempo,
  );
  const travellingX = _mixValue(arriving, previousX, centers[rawIndex] - 50);
  const returning = _getTravel(theme, frame, 122, theme.semantic.motion.whip);
  const guideX = frame < 49 ? 80 : _mixValue(returning, travellingX, 80);
  const formed = _getTravel(theme, frame, 20, 28);
  const { toolX, toolY } = _getToolPoint(input, theme, frame, formed);
  return {
    frame,
    centers,
    guideX,
    guideY: 350,
    formed,
    activeIndex: frame >= 49 && frame < 122 ? rawIndex : -1,
    toolX,
    toolY,
  };
}

/** Returns scaled stroke half-widths for Shared Jig Preparation shapes. */
export function getJigThemeMetrics(theme: ResolvedVideoTheme): JigThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const basePersonHalf = scales.stroke(2.5) / 2;
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    stationPersonHalf: basePersonHalf,
    makerPersonHalf: basePersonHalf * (32 / 48),
  };
}

/** Creates a non-text neighbor identity for jig geometry diagnostics. */
export function createJigNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SHARED_JIG_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getJigSlotDiagnostic(
  options: Readonly<JigDiagnosticOptions>,
): JigSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples exact guide, tool, and station coordinates across all 180 frames. */
export function getJigTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): JigFramePose[] {
  const centers = input.collaborators.map((_collaborator, index) => {
    return input.collaborators.length === 1
      ? 610
      : 350 + (index * 500) / (input.collaborators.length - 1);
  });
  return LOOP_FRAMES.map((frame) => {
    return _createPose(input, theme, centers, frame);
  });
}
