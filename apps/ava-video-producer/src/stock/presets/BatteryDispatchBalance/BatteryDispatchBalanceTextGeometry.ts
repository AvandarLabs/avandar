import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { interpolateFiniteRange } from "../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./BatteryDispatchBalance.schema";

/** Stock preset identity for Battery Dispatch Balance text slots. */
export const BATTERY_ITEM = "battery-dispatch-balance";

/** Scaled stroke half-widths derived from the active video theme. */
export type BatteryThemeMetrics = {
  defaultStrokeHalf: number;
  hairlineStrokeHalf: number;
  channelStrokeHalf: number;
  lossStrokeHalf: number;
  personStrokeHalf: number;
};

/** Operator hand coordinates and battery fill height at one loop frame. */
export type BatteryFramePose = {
  frame: number;
  handX: number;
  handY: number;
  fillHeight: number;
};

type BatteryDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type BatterySlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-widths for battery vessel and operator paths. */
export function getBatteryThemeMetrics(
  theme: ResolvedVideoTheme,
): BatteryThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    hairlineStrokeHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    channelStrokeHalf: scales.stroke(8) / 2,
    lossStrokeHalf: scales.stroke(5) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for Battery Dispatch diagnostics. */
export function createBatteryNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: BATTERY_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getBatterySlotDiagnostic(
  options: Readonly<BatteryDiagnosticOptions>,
): BatterySlotDiagnostic | undefined {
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
  return motionNeighbor
    ? getUncertifiedMotionEasingFromTheme({
        theme,
        kinds: ["travel"],
        neighbors: [motionNeighbor],
      })
    : undefined;
}

function _getTravelProgress(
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

function _interpolateProgress(
  from: number,
  to: number,
  progress: number,
): number {
  return progress >= 0 && progress <= 1
    ? interpolateFiniteRange({ from, to, progress })
    : from + (to - from) * progress;
}

/** Samples operator reach and stored fill height across 180 loop frames. */
export function getBatteryTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): BatteryFramePose[] {
  const { battery, cycle } = input;
  const peak =
    battery.initialStoredKwh + cycle.chargeInputKwh - cycle.chargeLossKwh;
  const final = peak - cycle.deliveredKwh - cycle.dischargeLossKwh;
  const whipFrames = theme.semantic.motion.whip;
  return LOOP_FRAMES.map((frame) => {
    const reach = _getTravelProgress(theme, frame, 68, whipFrames);
    const charge = _getTravelProgress(theme, frame, 36, 30);
    const dispatch = _getTravelProgress(theme, frame, 80, 28);
    const stored = dispatch
      ? _interpolateProgress(peak, final, dispatch)
      : _interpolateProgress(battery.initialStoredKwh, peak, charge);
    return {
      frame,
      handX: 449 + (480 - 449) * reach,
      handY: 111 + (105 - 111) * reach,
      fillHeight: 150 * (stored / battery.capacityKwh),
    };
  });
}
