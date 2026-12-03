import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Shared Workshop Booking text slots. */
export const SHARED_WORKSHOP_ITEM = "shared-workshop-booking";

/** Half-width of unscaled 1 px SVG strokes in Shared Workshop Booking. */
export const WORKSHOP_UNIT_HALF_STROKE = 0.5;

/** Motion easing kinds animating Shared Workshop Booking geometry. */
export type WorkshopMotionKind = "travel" | "entrance" | "exit";

/** Scaled stroke half-widths from the active video theme. */
export type WorkshopThemeMetrics = {
  outlineHalf: number;
  defaultHalf: number;
  emphasisHalf: number;
  machineHalf: number;
  personHalf: number;
};

/** One request's strip, person, hand, and usage state at a single frame. */
export type WorkshopRequestPose = {
  x: number;
  y: number;
  width: number;
  requestedX: number;
  requestedY: number;
  hasBooking: boolean;
  horizontal: number;
  vertical: number;
  use: number;
  strokeForward: number;
  strokeBack: number;
  personX: number;
  personY: number;
  handX: number;
  handY: number;
};

/** All request poses sampled at one integer loop frame. */
export type WorkshopFramePose = {
  frame: number;
  requests: readonly WorkshopRequestPose[];
};

/** Geometry diagnostic fields attached to a wrapped workshop text slot. */
export type WorkshopSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type WorkshopDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly WorkshopMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled stroke half-widths for Shared Workshop Booking shapes. */
export function getWorkshopThemeMetrics(
  theme: ResolvedVideoTheme,
): WorkshopThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    machineHalf: scales.stroke(5) / 2,
    personHalf: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for workshop geometry diagnostics. */
export function createWorkshopNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: SHARED_WORKSHOP_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getWorkshopSlotDiagnostic(
  options: Readonly<WorkshopDiagnosticOptions>,
): WorkshopSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionKinds = [],
    motionNeighbor,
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
  if (motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}
