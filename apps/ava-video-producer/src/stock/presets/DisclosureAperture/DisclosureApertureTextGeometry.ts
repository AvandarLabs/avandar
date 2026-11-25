import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { DisclosureFieldShared } from "./DisclosureField/DisclosureFieldShared";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./DisclosureAperture.schema";

/** Stock preset identity for Disclosure Aperture text slots. */
export const DISCLOSURE_APERTURE_ITEM = "disclosure-aperture";

/** Half of the literal 1 px SVG stroke on documents, panel, and field rows. */
export const DISCLOSURE_UNIT_HALF_STROKE = 0.5;

/** Scaled corner radii for Disclosure Aperture document and field boxes. */
export type DisclosureThemeMetrics = {
  documentRadius: number;
  fieldRadius: number;
};

/** Schedule entry for one shared field's outbound copy crossing. */
export type DisclosureCopySchedule = {
  fieldIndex: number;
  shareIndex: number;
  startFrame: number;
  isMountedInLoop: boolean;
};

/** One outbound copy's mounted state and row origin at a loop frame. */
export type DisclosureCopyPose = {
  fieldIndex: number;
  shareIndex: number;
  mounted: boolean;
  x: number;
  y: number;
};

/** Per-frame positions of every shared copy across the 180-frame loop. */
export type DisclosureFramePose = {
  frame: number;
  copies: readonly DisclosureCopyPose[];
};

type DisclosureDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor: TextSlotIdentity;
  shapeNeighbor: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type DisclosureSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const FIRST_CROSSING_CUE = 36;
const CROSSING_STAGGER_FRAMES = 12;
const CROSSING_FRAMES = 24;

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

/** Returns scaled document and field corner radii from the active theme. */
export function getDisclosureThemeMetrics(
  theme: ResolvedVideoTheme,
): DisclosureThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    documentRadius: scales.corner(theme.semantic.corner.chip),
    fieldRadius: scales.corner(DisclosureFieldShared.FIELD_CORNER),
  };
}

/** Creates a non-text neighbor identity for Disclosure Aperture diagnostics. */
export function createDisclosureNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: DISCLOSURE_APERTURE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel easing diagnostics. */
export function getDisclosureSlotDiagnostic(
  options: Readonly<DisclosureDiagnosticOptions>,
): DisclosureSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (theme.semantic.sketch.shape.roughness > 0) {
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

/** Computes crossing start frames and 0..179 mount status for shared fields. */
export function getDisclosureCopySchedule(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): DisclosureCopySchedule[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const stagger = scales.scaleStagger(CROSSING_STAGGER_FRAMES);
  const sharedIndices = input.fields.flatMap((field, fieldIndex) => {
    return field.disclosure === "share" ? [fieldIndex] : [];
  });
  return sharedIndices.map((fieldIndex, shareIndex) => {
    const startFrame = FIRST_CROSSING_CUE + shareIndex * stagger;
    return {
      fieldIndex,
      shareIndex,
      startFrame,
      isMountedInLoop: startFrame <= 179,
    };
  });
}

/** Samples outbound copy positions across all 180 loop frames. */
export function getDisclosureTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  schedule: readonly DisclosureCopySchedule[],
): DisclosureFramePose[] {
  const sourceX = input.direction === "left-to-right" ? 60 : 540;
  const destinationX = input.direction === "left-to-right" ? 540 : 60;
  return LOOP_FRAMES.map((frame) => {
    const copies = schedule.map((entry) => {
      const mounted = frame >= entry.startFrame;
      const progress = getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: entry.startFrame,
        authoredFrames: CROSSING_FRAMES,
      });
      return {
        fieldIndex: entry.fieldIndex,
        shareIndex: entry.shareIndex,
        mounted,
        x: _mix(progress, sourceX, destinationX),
        y: 168 + entry.fieldIndex * 68 - 4 * Math.sin(progress * Math.PI),
      };
    });
    return { frame, copies };
  });
}
