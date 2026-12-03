import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ServiceablePanelSwap.schema";

/** Stock preset identity for Serviceable Panel Swap text slots. */
export const SERVICE_PANEL_ITEM = "serviceable-panel-swap";

/** Scaled stroke and corner dimensions for Serviceable Panel Swap shapes. */
export type ServicePanelThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  personStrokeHalf: number;
  moduleCornerRadius: number;
  enclosureCornerRadius: number;
};

/** Animated module, latch, and worker coordinates at one loop frame. */
export type ServicePanelFramePose = {
  frame: number;
  targetIndex: number;
  slotX: number;
  originalX: number;
  originalY: number;
  replacementX: number;
  replacementY: number;
  latchOpen: number;
  handX: number;
  handY: number;
};

type ServiceDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor: TextSlotIdentity;
  shapeNeighbor: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type ServiceSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ServiceHandOptions = {
  frame: number;
  slotX: number;
  latchOpen: number;
  originalX: number;
  originalY: number;
  replacementX: number;
  replacementY: number;
};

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

function _getServiceHand(options: Readonly<ServiceHandOptions>): {
  handX: number;
  handY: number;
} {
  const {
    frame,
    slotX,
    latchOpen,
    originalX,
    originalY,
    replacementX,
    replacementY,
  } = options;
  if (frame < 79) {
    return { handX: slotX + 136, handY: 223 - 38 * latchOpen };
  }
  if (frame < 95) {
    return { handX: originalX + 136, handY: originalY };
  }
  if (frame < 111) {
    return { handX: replacementX + 136, handY: replacementY };
  }
  return { handX: slotX + 136, handY: 223 - 38 * latchOpen };
}

function _createPose(
  theme: ResolvedVideoTheme,
  targetIndex: number,
  slotX: number,
  frame: number,
): ServicePanelFramePose {
  const { whip, chip } = theme.semantic.motion;
  const originalX = _mixValue(_getTravel(theme, frame, 86, whip), slotX, 60);
  const originalY = _mixValue(_getTravel(theme, frame, 79, 7), 235, 430);
  const replacementX = _mixValue(
    _getTravel(theme, frame, 95, whip),
    750,
    slotX,
  );
  const replacementY = _mixValue(_getTravel(theme, frame, 103, 7), 430, 235);
  const latchOpen =
    _getTravel(theme, frame, 43, 35) *
    (1 - _getTravel(theme, frame, 110, chip));
  const { handX, handY } = _getServiceHand({
    frame,
    slotX,
    latchOpen,
    originalX,
    originalY,
    replacementX,
    replacementY,
  });
  return {
    frame,
    targetIndex,
    slotX,
    originalX,
    originalY,
    replacementX,
    replacementY,
    latchOpen,
    handX,
    handY,
  };
}

/** Returns scaled stroke half-widths and corner radii for panel swap shapes. */
export function getServicePanelThemeMetrics(
  theme: ResolvedVideoTheme,
  enclosure: Input["enclosure"],
): ServicePanelThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
    moduleCornerRadius: scales.corner(6),
    enclosureCornerRadius: scales.corner(
      enclosure === "console" ? theme.semantic.corner.panel : 2,
    ),
  };
}

/** Creates a non-text neighbor identity for panel swap geometry diagnostics. */
export function createServicePanelNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SERVICE_PANEL_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getServicePanelSlotDiagnostic(
  options: Readonly<ServiceDiagnosticOptions>,
): ServiceSlotDiagnostic | undefined {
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

/** Samples module, latch, and worker coordinates across all 180 frames. */
export function getServicePanelTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ServicePanelFramePose[] {
  const targetIndex = input.modules.findIndex(
    propEq("id", input.replacement.targetModuleId),
  );
  const slotX = 180 + targetIndex * 170;
  return LOOP_FRAMES.map((frame) => {
    return _createPose(theme, targetIndex, slotX, frame);
  });
}
