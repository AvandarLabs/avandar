import { propEq } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { normalizeFiniteRange } from "../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ContactWindowOverlap.schema";

/** Stock preset identity for Contact Window Overlap text slots. */
export const CONTACT_OVERLAP_ITEM = "contact-window-overlap";

/** Half-width of unscaled 1 px SVG strokes in Contact Window Overlap. */
export const CONTACT_UNIT_HALF_STROKE = 0.5;

const PERSON_STROKE = 2.5;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Scaled stroke half-widths and stencil x-span for overlap geometry. */
export type ContactThemeMetrics = {
  defaultHalf: number;
  personStroke: number;
  stencilStartX: number;
  stencilEndX: number;
};

/** Stencil descent, ribbon reveals, and ledger reveal at one integer frame. */
export type ContactFramePose = {
  frame: number;
  stencilVisible: boolean;
  stencilY: number;
  ribbonVisible: readonly boolean[];
  overlapVisible: readonly boolean[];
  ledgerVisible: boolean;
};

/** Geometry diagnostic fields attached to a contact overlap text slot. */
export type ContactSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ContactDiagnosticOptions = {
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
  authoredFrames = theme.semantic.motion.reveal.duration ??
    theme.semantic.motion.panel,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames,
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

/** Returns scaled stroke widths and investigation-window x endpoints. */
export function getContactThemeMetrics(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ContactThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const start =
    280 +
    630 *
      normalizeFiniteRange({
        value: input.investigationWindow.start,
        min: 0,
        max: input.axis.end,
      });
  const end =
    280 +
    630 *
      normalizeFiniteRange({
        value: input.investigationWindow.end,
        min: 0,
        max: input.axis.end,
      });
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    personStroke: scales.stroke(PERSON_STROKE),
    stencilStartX: start,
    stencilEndX: end,
  };
}

/** Computes overlap, non-overlap, and unknown partition counts for records. */
export function getContactOverlapCounts(
  input: Readonly<Input>,
): readonly [number, number, number] {
  const unknown = input.records.filter(propEq("start", null)).length;
  const overlapping = input.records.filter((record) => {
    return (
      record.start !== null &&
      record.end !== null &&
      Math.max(record.start, input.investigationWindow.start) <
        Math.min(record.end, input.investigationWindow.end)
    );
  }).length;
  return [overlapping, input.records.length - unknown - overlapping, unknown];
}

/** Creates a non-text neighbor identity for contact overlap diagnostics. */
export function createContactNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CONTACT_OVERLAP_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getContactSlotDiagnostic(
  options: Readonly<ContactDiagnosticOptions>,
): ContactSlotDiagnostic | undefined {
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

/** Samples stencil travel and staggered ribbon/ledger reveals across frames. */
export function getContactTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ContactFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const staggerStep = scaleStagger(2);
  return LOOP_FRAMES.map((frame) => {
    const travel = _travelRamp(theme, frame, 36, 60);
    return {
      frame,
      stencilVisible: _revealRamp(theme, frame, 36) > 0,
      stencilY: 85 + (195 - 85) * travel,
      ribbonVisible: input.records.map((_record, index) => {
        return _revealRamp(theme, frame, 12 + index * staggerStep) > 0;
      }),
      overlapVisible: input.records.map((_record, index) => {
        return _revealRamp(theme, frame, 96 + index * staggerStep, 10) > 0;
      }),
      ledgerVisible: _revealRamp(theme, frame, 116, 10) > 0,
    };
  });
}
