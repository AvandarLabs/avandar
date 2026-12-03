import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./AidCargoModeHandoff.schema";

/** Stock preset identity for Aid Cargo Mode Handoff text slots. */
export const AID_CARGO_ITEM = "aid-cargo-mode-handoff";

/** Scaled stroke and corner geometry derived from the active video theme. */
export type AidCargoThemeMetrics = {
  defaultStrokeHalf: number;
  personStrokeHalf: number;
  parcelCornerRadius: number;
};

/** One parcel's viewBox position and active transfer mechanism at one frame. */
export type AidCargoParcelPose = {
  x: number;
  y: number;
  mechanism: "hoist" | "handcart" | undefined;
};

/** Carrier centers and parcel poses sampled at one loop frame. */
export type AidCargoFramePose = {
  frame: number;
  carrierXs: readonly number[];
  parcels: readonly AidCargoParcelPose[];
};

type AidCargoDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type AidCargoSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getCarrierX(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  index: number,
): number {
  const destination = 170 + (index * 620) / (input.carriers.length - 1);
  const isFinal = index === input.carriers.length - 1;
  const distance = index === 0 ? 0 : isFinal ? 76 : 60;
  const startFrame = index === 1 ? 66 : 112;
  const duration = isFinal ? (index === 1 ? 30 : 20) : 14;
  // Carrier travel passes raw duration without tempo scaling in the renderer.
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames: duration * theme.semantic.motion.tempo,
  });
  const fromX = destination - distance;
  const toX = destination + (isFinal ? 16 : 0);
  return fromX + (toX - fromX) * progress;
}

function _getParcelPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  carrierXs: readonly number[],
  frame: number,
  parcelIndex: number,
): AidCargoParcelPose {
  const offset = (parcelIndex - (input.parcels.length - 1) / 2) * 42;
  const boundary =
    input.carriers.length === 3 && frame >= 84 + parcelIndex * 2 ? 1 : 0;
  const startFrame = (boundary === 0 ? 36 : 84) + parcelIndex * 2;
  const travel = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames: 20,
  });
  const sourceX = carrierXs[boundary];
  const receiverX = carrierXs[boundary + 1];
  const mechanism =
    travel > 0 && travel < 1
      ? input.transferMethod === "hoist-and-cart" && boundary === 0
        ? "hoist"
        : "handcart"
      : undefined;
  return {
    x: sourceX + (receiverX - sourceX) * travel + offset,
    y: 300 - Math.sin(travel * Math.PI) * 78,
    mechanism,
  };
}

/** Returns scaled stroke half-widths and parcel chip radius for the theme. */
export function getAidCargoThemeMetrics(
  theme: ResolvedVideoTheme,
): AidCargoThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
    parcelCornerRadius: scales.corner(theme.semantic.corner.chip),
  };
}

/** Creates a non-text neighbor identity for Aid Cargo Mode Handoff checks. */
export function createAidCargoNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: AID_CARGO_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getAidCargoSlotDiagnostic(
  options: Readonly<AidCargoDiagnosticOptions>,
): AidCargoSlotDiagnostic | undefined {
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

/** Samples carrier and parcel poses across all 180 loop frames. */
export function getAidCargoTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): AidCargoFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    const carrierXs = input.carriers.map((_carrier, index) => {
      return _getCarrierX(input, theme, frame, index);
    });
    const parcels = input.parcels.map((_parcel, parcelIndex) => {
      return _getParcelPose(input, theme, carrierXs, frame, parcelIndex);
    });
    return { frame, carrierXs, parcels };
  });
}
