import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./BenefitShortfallCorrection.schema";

/** Stock preset identity for Benefit Shortfall Correction text slots. */
export const BENEFIT_ITEM = "benefit-shortfall-correction";

/** Scaled stroke half-widths derived from the active video theme. */
export type BenefitThemeMetrics = {
  emphasisStrokeHalf: number;
  heavyStrokeHalf: number;
  personStrokeHalf: number;
};

/** One payment unit's token position and handling state at a single frame. */
export type BenefitUnitPose = {
  paymentIndex: number;
  unitIndex: number;
  x: number;
  y: number;
  tokenY: number;
  isOriginal: boolean;
  isCorrection: boolean;
  isHandling: boolean;
};

/** Unit poses and gap-pointer visibility sampled at one loop frame. */
export type BenefitFramePose = {
  frame: number;
  showGapPointer: boolean;
  units: readonly BenefitUnitPose[];
};

type BenefitDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type BenefitSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getTokenY(
  theme: ResolvedVideoTheme,
  frame: number,
  y: number,
  isOriginal: boolean,
  correctionStart: number,
): number {
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: isOriginal ? 36 : correctionStart,
    authoredFrames: isOriginal ? 24 : 32,
  });
  return isOriginal ? y + 4 + 20 * progress : y + 92 + (24 - 92) * progress;
}

function _getUnitPose(
  payment: Input["payments"][number],
  theme: ResolvedVideoTheme,
  staggerStep: number,
  frame: number,
  paymentIndex: number,
  unitIndex: number,
): BenefitUnitPose {
  const y = 306 + paymentIndex * 120;
  const isOriginal = unitIndex < payment.receivedUnits;
  const isCorrection =
    unitIndex >= payment.receivedUnits &&
    unitIndex < payment.receivedUnits + payment.correctionUnits;
  const correctionStart = 72 + paymentIndex * staggerStep;
  return {
    paymentIndex,
    unitIndex,
    x: 330 + unitIndex * 68,
    y,
    tokenY: _getTokenY(theme, frame, y, isOriginal, correctionStart),
    isOriginal,
    isCorrection,
    isHandling:
      isCorrection &&
      unitIndex === payment.receivedUnits &&
      frame >= correctionStart &&
      frame <= 104 + paymentIndex * staggerStep,
  };
}

/** Returns scaled stroke half-widths for pointers, hands, and person glyphs. */
export function getBenefitThemeMetrics(
  theme: ResolvedVideoTheme,
): BenefitThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisStrokeHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyStrokeHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for Benefit Shortfall diagnostics. */
export function createBenefitNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: BENEFIT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getBenefitSlotDiagnostic(
  options: Readonly<BenefitDiagnosticOptions>,
): BenefitSlotDiagnostic | undefined {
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

/** Samples payment unit positions and handling visibility across 180 frames. */
export function getBenefitTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): BenefitFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const staggerStep = scaleStagger(4);
  return LOOP_FRAMES.map((frame) => {
    const units = input.payments.flatMap((payment, paymentIndex) => {
      return Array.from(
        { length: payment.statedUnits },
        (_unused, unitIndex) => {
          return _getUnitPose(
            payment,
            theme,
            staggerStep,
            frame,
            paymentIndex,
            unitIndex,
          );
        },
      );
    });
    return {
      frame,
      showGapPointer: frame >= 60 && frame <= 70,
      units,
    };
  });
}
