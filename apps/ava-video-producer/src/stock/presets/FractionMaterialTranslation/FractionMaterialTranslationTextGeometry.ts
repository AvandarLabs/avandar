import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./FractionMaterialTranslation.schema";

/** Stock preset identity for Fraction Material Translation text slots. */
export const FRACTION_MATERIAL_ITEM = "fraction-material-translation";

/** Half of the literal 1 px SVG stroke on folded-paper and board frames. */
export const FRACTION_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths for Fraction Material Translation. */
export type FractionThemeMetrics = {
  hairlineHalf: number;
  defaultHalf: number;
  emphasisHalf: number;
  personHalf: number;
};

/** Frame-sampled desk, material, and learner-hand state across `0..179`. */
export type FractionFramePose = {
  frame: number;
  comparison: number;
  materialProgress: number;
  handReach: number;
  deskXs: readonly number[];
  deskY: number;
  showTicks: boolean;
};

type FractionDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
  motionNeighbor?: TextSlotIdentity;
};

/** Diagnostic fields returned for unsupported Fraction geometry. */
export type FractionSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const PERSON_BASE_STROKE = 2.5;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _progress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "reveal",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns initial and final horizontal centers for representation `index`. */
export function getFractionDeskRange(
  count: number,
  index: number,
): { initialX: number; finalX: number } {
  return {
    initialX: count === 2 ? 270 + index * 420 : 180 + index * 300,
    finalX: count === 2 ? 350 + index * 260 : 240 + index * 240,
  };
}

/** Returns scaled stroke half-widths from semantic tokens. */
export function getFractionThemeMetrics(
  theme: ResolvedVideoTheme,
): FractionThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personHalf: scales.stroke(PERSON_BASE_STROKE) / 2,
  };
}

/** Creates a non-text neighbor identity for Fraction Material Translation. */
export function createFractionNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: FRACTION_MATERIAL_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/reveal motion diagnostics. */
export function getFractionSlotDiagnostic(
  options: Readonly<FractionDiagnosticOptions>,
): FractionSlotDiagnostic | undefined {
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
  if (!motionNeighbor || !motionKinds || motionKinds.length === 0) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples desk positions, material folding/gathering, and hand reach. */
export function getFractionTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): FractionFramePose[] {
  const chip = theme.semantic.motion.chip;
  const press = theme.semantic.motion.press;
  const count = input.representations.length;
  const isShared = input.resolvedArrangement === "shared-table";
  return LOOP_FRAMES.map((frame) => {
    const comparison = isShared ? _progress(theme, "travel", frame, 88, 20) : 0;
    const materialProgress = _progress(theme, "travel", frame, 36, 48);
    const handReach =
      _progress(theme, "reveal", frame, 30, chip) *
      (1 - _progress(theme, "reveal", frame, 84, press));
    const deskXs = input.representations.map((_rep, index) => {
      const { initialX, finalX } = getFractionDeskRange(count, index);
      return _mix(comparison, initialX, finalX);
    });
    return {
      frame,
      comparison,
      materialProgress,
      handReach,
      deskXs,
      deskY: _mix(comparison, 330, 360),
      showTicks: frame >= 88 && frame < 126,
    };
  });
}
