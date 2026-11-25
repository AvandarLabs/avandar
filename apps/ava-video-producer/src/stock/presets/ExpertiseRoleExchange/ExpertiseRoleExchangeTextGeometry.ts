import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type {
  EasingValue,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ExpertiseRoleExchange.schema";

/** Stock preset identity for Expertise Role Exchange text slots. */
export const EXPERTISE_ITEM = "expertise-role-exchange";
/** Half of the literal 1 px stroke on the worktable mat rectangle. */
export const EXPERTISE_UNIT_HALF_STROKE = 0.5;
/** Scale factor applied by `PersonGlyph` when `size = 72`. */
export const EXPERTISE_PERSON_SCALE = 72 / 48;

/** Scaled stroke half-widths used by Expertise Role Exchange shapes. */
export type ExpertiseThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  heavyHalf: number;
  personStrokeHalf: number;
};

/** Hand coordinates for one participant at one loop frame. */
export type ExpertiseHandPose = {
  seatX: number;
  handX: number;
  handY: number;
};

/** Complete visibility and motion pose at one loop frame. */
export type ExpertiseFramePose = {
  frame: number;
  topicIndex: 0 | 1;
  toolX: number;
  demonstration: number;
  peopleVisible: [boolean, boolean];
  demonstrateVisible: boolean;
  worktableVisible: boolean;
  toolVisible: boolean;
  topicLabelVisible: boolean;
  summaryVisible: boolean;
  closingVisible: boolean;
  hands: [ExpertiseHandPose, ExpertiseHandPose];
};

type ExpertiseDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "entrance" | "reveal">;
  checkExitEasing?: boolean;
};

type ExpertiseSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Returns scaled stroke half-widths from the resolved theme. */
export function getExpertiseThemeMetrics(
  theme: ResolvedVideoTheme,
): ExpertiseThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personStrokeHalf: (scales.stroke(2.5) / 2) * EXPERTISE_PERSON_SCALE,
  };
}

/** Creates a non-text neighbor identity for expertise-exchange diagnostics. */
export function createExpertiseNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: EXPERTISE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns participant seat and label x coordinates for the arrangement. */
export function getExpertiseSeatX(
  input: Readonly<Input>,
  index: 0 | 1,
): { seatX: number; labelX: number } {
  const isSide = input.tableArrangement === "side-by-side";
  const seatX = index === 0 ? (isSide ? 350 : 210) : isSide ? 610 : 750;
  const labelX = index === 0 ? (isSide ? 240 : 60) : isSide ? 500 : 680;
  return { seatX, labelX };
}

function _isEasingUncertified(easing: EasingValue | undefined): boolean {
  if (!easing) {
    return true;
  }
  if ("powerInOut" in easing) {
    return !Number.isFinite(easing.powerInOut) || easing.powerInOut < 1;
  }
  return (
    !Number.isFinite(easing[1]) ||
    !Number.isFinite(easing[3]) ||
    Math.min(0, 1, easing[1], easing[3]) < 0 ||
    Math.max(0, 1, easing[1], easing[3]) > 1
  );
}

function _getExitDiagnostic(
  theme: ResolvedVideoTheme,
  motionNeighbor: TextSlotIdentity,
): ExpertiseSlotDiagnostic | undefined {
  const { motion } = theme.semantic;
  const easing =
    motion.easingProfile === "authored"
      ? motion.exit.easing
      : motion.easingProfiles[motion.easingProfile];
  if (!_isEasingUncertified(easing)) {
    return undefined;
  }
  return {
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField:
      motion.easingProfile === "authored"
        ? "motion.exit.easing"
        : `motion.easingProfiles.${motion.easingProfile}`,
    unsupportedNeighbors: [motionNeighbor],
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getExpertiseSlotDiagnostic(
  options: Readonly<ExpertiseDiagnosticOptions>,
): ExpertiseSlotDiagnostic | undefined {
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
  if (!motionNeighbor) {
    return undefined;
  }
  const sharedMotion = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: options.motionKinds ?? ["travel", "entrance", "reveal"],
    neighbors: [motionNeighbor],
  });
  return (
    sharedMotion ??
    (options.checkExitEasing
      ? _getExitDiagnostic(theme, motionNeighbor)
      : undefined)
  );
}
