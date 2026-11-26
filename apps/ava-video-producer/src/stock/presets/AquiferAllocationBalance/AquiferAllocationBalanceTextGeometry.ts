import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { interpolateFiniteRange } from "../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./AquiferAllocationBalance.schema";

/** Stock preset identity for Aquifer Allocation Balance text slots. */
export const AQUIFER_ITEM = "aquifer-allocation-balance";

/** Scaled stroke half-widths and cell corner radius from the active theme. */
export type AquiferThemeMetrics = {
  defaultStrokeHalf: number;
  hairlineStrokeHalf: number;
  emphasisStrokeHalf: number;
  flowStrokeHalf: number;
  personStrokeHalf: number;
  requestCornerRadius: number;
};

/** Planner handle coordinates and storage fill height at one loop frame. */
export type AquiferFramePose = {
  frame: number;
  knobX: number;
  handX: number;
  storageHeight: number;
};

type AquiferDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type AquiferSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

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

/** Returns scaled stroke half-widths and request boundary corner radius. */
export function getAquiferThemeMetrics(
  theme: ResolvedVideoTheme,
): AquiferThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    hairlineStrokeHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    emphasisStrokeHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    flowStrokeHalf: scales.stroke(7) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
    requestCornerRadius: scales.corner(theme.semantic.corner.cell),
  };
}

/** Creates a non-text neighbor identity for Aquifer Allocation diagnostics. */
export function createAquiferNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: AQUIFER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getAquiferSlotDiagnostic(
  options: Readonly<AquiferDiagnosticOptions>,
): AquiferSlotDiagnostic | undefined {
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

function _interpolateProgress(
  from: number,
  to: number,
  progress: number,
): number {
  return progress >= 0 && progress <= 1
    ? interpolateFiniteRange({ from, to, progress })
    : from + (to - from) * progress;
}

/** Samples planner reach and aquifer storage height across 180 frames. */
export function getAquiferTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): AquiferFramePose[] {
  const { aquifer, flows } = input;
  const share = flows.requestedWithdrawalM3
    ? flows.approvedWithdrawalM3 / flows.requestedWithdrawalM3
    : 0;
  const peak = aquifer.initialM3 + flows.rechargeM3;
  const final = peak - flows.naturalOutflowM3 - flows.approvedWithdrawalM3;
  const whipFrames = theme.semantic.motion.whip;
  return LOOP_FRAMES.map((frame) => {
    const reach = _getTravelProgress(theme, frame, 28, whipFrames);
    const set = _getTravelProgress(theme, frame, 36, 14);
    const recharge = _getTravelProgress(theme, frame, 36, 30);
    const withdraw = _getTravelProgress(theme, frame, 72, 36);
    const knobX = 220 + 100 * share * set;
    const storage = withdraw
      ? _interpolateProgress(peak, final, withdraw)
      : _interpolateProgress(aquifer.initialM3, peak, recharge);
    return {
      frame,
      knobX,
      handX: 190 + (knobX - 190) * reach,
      storageHeight: 150 * (storage / aquifer.diagramCapacityM3),
    };
  });
}
