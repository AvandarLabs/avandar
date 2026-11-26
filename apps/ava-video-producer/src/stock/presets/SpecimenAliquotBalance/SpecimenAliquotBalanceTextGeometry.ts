import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SpecimenAliquotBalance.schema";

/** Stock preset identity for Specimen Aliquot Balance text slots. */
export const SPECIMEN_ALIQUOT_BALANCE_ITEM = "specimen-aliquot-balance";

/** Scaled stroke half-widths for Specimen Aliquot Balance geometry. */
export type SpecimenThemeMetrics = {
  tubeHalf: number;
  rimHalf: number;
  lineageHalf: number;
};

/** Per-frame visibility and conserved volumes for Specimen Aliquot Balance. */
export type SpecimenFramePose = {
  frame: number;
  visible: boolean;
  equationVisible: boolean;
  parentVolume: number;
  transferred: number;
  aliquotVolumes: readonly number[];
};

type SpecimenDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type SpecimenSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const RIM_STROKE = 7;
const LINEAGE_HALF_STROKE = 0.5;
const FILL_START_FRAME = 36;
const FILL_STAGGER_FRAMES = 12;
const FILL_DURATION_FRAMES = 24;
const ROOT_REVEAL_FRAME = 12;
const EQUATION_FRAME = 108;

/** Returns scaled stroke half-widths for Specimen Aliquot Balance shapes. */
export function getSpecimenThemeMetrics(
  theme: ResolvedVideoTheme,
): SpecimenThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    tubeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    rimHalf: scales.stroke(RIM_STROKE) / 2,
    lineageHalf: LINEAGE_HALF_STROKE,
  };
}

/** Creates a non-text neighbor identity for specimen diagnostics. */
export function createSpecimenNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SPECIMEN_ALIQUOT_BALANCE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified reveal/entrance easing diagnostics. */
export function getSpecimenSlotDiagnostic(
  options: Readonly<SpecimenDiagnosticOptions>,
): SpecimenSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor } = options;
  if (theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal", "entrance"],
    neighbors: [motionNeighbor],
  });
}

/** Samples visibility and conserved tube volumes across 180 frames. */
export function getSpecimenTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SpecimenFramePose[] {
  const { motion } = theme.semantic;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const stagger = scaleStagger(FILL_STAGGER_FRAMES);
  return LOOP_FRAMES.map((frame) => {
    const visible =
      getMotionEasingProgressFromTheme({
        theme,
        kind: "reveal",
        frame,
        startFrame: ROOT_REVEAL_FRAME,
        authoredFrames: motion.hero,
      }) > 0;
    const aliquotVolumes = input.aliquots.map((aliquot, index) => {
      const progress = getMotionEasingProgressFromTheme({
        theme,
        kind: "entrance",
        frame,
        startFrame: FILL_START_FRAME + index * stagger,
        authoredFrames: FILL_DURATION_FRAMES,
      });
      return aliquot.volume * progress;
    });
    const transferred = aliquotVolumes.reduce((total, volume) => {
      return total + volume;
    }, 0);
    return {
      frame,
      visible,
      equationVisible: visible && input.showEquation && frame >= EQUATION_FRAME,
      parentVolume: input.parent.volume - transferred,
      transferred,
      aliquotVolumes,
    };
  });
}
