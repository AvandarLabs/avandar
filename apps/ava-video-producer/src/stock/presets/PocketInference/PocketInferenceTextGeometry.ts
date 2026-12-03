import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PocketInference.schema";

/** Stock preset identity for Pocket Inference text slots. */
export const POCKET_INFERENCE_ITEM = "pocket-inference";

/** Half-width of unscaled 1 px SVG strokes in Pocket Inference. */
export const POCKET_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths, casing frame, and corner radii. */
export type PocketThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  deviceX: number;
  deviceWidth: number;
  deviceRadius: number;
  socketRadius: number;
  cartridgeRadius: number;
  writingRadius: number;
};

/** Cartridge, input, and response motion state at one integer frame. */
export type PocketFramePose = {
  frame: number;
  cartridgeVisible: boolean;
  cartridgeY: number;
  inputVisible: boolean;
  inputY: number;
  responseProgress: number;
};

type PocketDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

/** Geometry diagnostic fields attached to a wrapped text slot. */
export type PocketSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const PHONE_CORNER = 38;
const SOCKET_CLOSED_CORNER = 16;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-widths, casing geometry, and corner radii. */
export function getPocketThemeMetrics(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PocketThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const isPhone = input.deviceShape === "phone";
  const rawDeviceCorner = isPhone ? PHONE_CORNER : theme.semantic.corner.panel;
  const rawSocketCorner = input.showCutaway
    ? theme.semantic.corner.chip
    : SOCKET_CLOSED_CORNER;
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    deviceX: isPhone ? 174 : 142,
    deviceWidth: isPhone ? 612 : 676,
    deviceRadius: scales.corner(rawDeviceCorner),
    socketRadius: scales.corner(rawSocketCorner),
    cartridgeRadius: scales.corner(6),
    writingRadius: scales.corner(3),
  };
}

/** Creates a non-text neighbor identity for pocket geometry diagnostics. */
export function createPocketNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: POCKET_INFERENCE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getPocketSlotDiagnostic(
  options: Readonly<PocketDiagnosticOptions>,
): PocketSlotDiagnostic | undefined {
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
    kinds: ["reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples cartridge, input, and response motion poses across 180 frames. */
export function getPocketTimelineFromTheme(
  theme: ResolvedVideoTheme,
): PocketFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    const cartridgeOpacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 20,
      authoredFrames: theme.semantic.motion.chip,
    });
    const cartridgeMove = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 20,
      authoredFrames: 16,
    });
    const inputProgress = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 38,
      authoredFrames: 16,
    });
    const responseProgress = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 80,
      authoredFrames: 28,
    });
    return {
      frame,
      cartridgeVisible: cartridgeOpacity > 0,
      cartridgeY: 106 + (130 - 106) * cartridgeMove,
      inputVisible: inputProgress > 0,
      inputY: 218 + (228 - 218) * inputProgress,
      responseProgress,
    };
  });
}
