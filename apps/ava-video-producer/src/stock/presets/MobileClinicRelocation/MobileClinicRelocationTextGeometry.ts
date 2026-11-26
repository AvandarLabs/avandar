import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./MobileClinicRelocation.schema";

/** Stock preset identity for Mobile Clinic Relocation text slots. */
export const MOBILE_CLINIC_ITEM = "mobile-clinic-relocation";
/** Half stroke width of default 1 px SVG lines, circles, and slot tabs. */
export const MOBILE_CLINIC_STROKE_HALF = 0.5;
/** Ordered ledger row keys matching `ClinicLedger` column indices. */
export const MOBILE_CLINIC_LEDGER_KEYS = [
  "people",
  "booked",
  "unbooked",
  "slots",
  "open",
] as const;

/** Two-dimensional point in authored viewBox coordinates. */
export type MobileClinicPoint = Readonly<{ x: number; y: number }>;

/** Scaled stroke halves derived from the active video theme. */
export type MobileClinicThemeMetrics = {
  routeStrokeHalf: number;
  vehicleStrokeHalf: number;
  personStrokeHalf: number;
};

/** Vehicle center and awning extension sampled at one loop frame. */
export type MobileClinicFramePose = {
  frame: number;
  x: number;
  y: number;
  awning: number;
};

/** Motion curve kinds driving animated clinic obstacles. */
export type MobileClinicMotionKind = "travel" | "exit" | "entrance";

type MobileClinicBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: "box" | "shape" | "plain";
  motions?: readonly MobileClinicMotionKind[];
}>;

type MobileClinicPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly MobileClinicPoint[];
  kind: "box" | "shape" | "plain";
  motions?: readonly MobileClinicMotionKind[];
}>;

type MobileClinicCircleObstacle = Readonly<{
  shape: "circle";
  cx: number;
  cy: number;
  radius: number;
  kind: "box" | "shape" | "plain";
  motions?: readonly MobileClinicMotionKind[];
}>;

/** Exact 2D obstacle primitive with sketch and motion attribution tags. */
export type MobileClinicObstacle =
  | MobileClinicBoxObstacle
  | MobileClinicPolygonObstacle
  | MobileClinicCircleObstacle;

/** Unsupported-geometry diagnostic fields for Mobile Clinic slots. */
export type MobileClinicSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type MobileClinicDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly MobileClinicMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled route, vehicle, and person stroke halves from the theme. */
export function getMobileClinicThemeMetrics(
  theme: ResolvedVideoTheme,
): MobileClinicThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    routeStrokeHalf: scales.stroke(18) / 2,
    vehicleStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
  };
}

/** Projects one normalized site coordinate into authored viewBox units. */
export function getMobileClinicSitePoint(
  site: Readonly<Input["sites"][number]>,
): MobileClinicPoint {
  return { x: 70 + site.x * 430, y: 125 + site.y * 200 };
}

/** Creates a non-text neighbor identity for mobile clinic diagnostics. */
export function createMobileClinicNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: MOBILE_CLINIC_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion diagnostics. */
export function getMobileClinicSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionKinds,
  motionNeighbor,
}: Readonly<MobileClinicDiagnosticOptions>):
  | MobileClinicSlotDiagnostic
  | undefined {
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

/** Samples vehicle translation and awning opening across 180 loop frames. */
export function getMobileClinicTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): MobileClinicFramePose[] {
  const start = getMobileClinicSitePoint(input.sites[0]);
  const end = getMobileClinicSitePoint(input.sites[1]);
  const panelFrames = theme.semantic.motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 50,
      authoredFrames: 46,
    });
    const fold = getMotionEasingProgressFromTheme({
      theme,
      kind: "exit",
      frame,
      startFrame: 41,
      authoredFrames: panelFrames,
    });
    const unfold = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 96,
      authoredFrames: 17,
    });
    return {
      frame,
      x: start.x + (end.x - start.x) * progress,
      y: start.y + (end.y - start.y) * progress,
      awning: 1 - fold + unfold,
    };
  });
}
