import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./InterpretedCaseDialogue.schema";

/** Stock preset identity for Interpreted Case Dialogue text slots. */
export const INTERPRETED_DIALOGUE_ITEM = "interpreted-case-dialogue";

/** Half-width of unscaled 1 px SVG strokes in Interpreted Case Dialogue. */
export const DIALOGUE_UNIT_HALF_STROKE = 0.5;

/** 2D point in authored viewBox coordinates. */
export type DialoguePoint = Readonly<{ x: number; y: number }>;

/** Scaled stroke half-widths and card corner radius from the active theme. */
export type DialogueThemeMetrics = Readonly<{
  defaultHalf: number;
  hairlineHalf: number;
  emphasisHalf: number;
  tableHalf: number;
  personHalf: number;
  cardRadius: number;
}>;

/** Authored geometry and identity for one original or interpreted bubble. */
export type DialogueBubbleRect = Readonly<{
  turnIndex: number;
  interpreted: boolean;
  slotPrefix: string;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeHalf: number;
  mountAfterFrame: number;
}>;

/** Speaking and interpreting gesture amplitudes sampled at one loop frame. */
export type DialogueFramePose = Readonly<{
  frame: number;
  first: number;
  second: number;
}>;

/** Geometry diagnostic fields attached to a dialogue text slot. */
export type DialogueSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type DialogueDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _sampleChipReveal(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames: theme.semantic.motion.chip,
  });
}

/** Returns scaled stroke half-widths and card radius from the active theme. */
export function getDialogueThemeMetrics(
  theme: ResolvedVideoTheme,
): DialogueThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    tableHalf: scales.stroke(5) / 2,
    personHalf: scales.stroke(2.5) / 2,
    cardRadius: scales.corner(theme.semantic.corner.card),
  };
}

/** Computes the four bubble rectangles for the active `bubbleLayout` mode. */
export function getDialogueBubbleRects(
  input: Readonly<Input>,
  metrics: Readonly<DialogueThemeMetrics>,
): DialogueBubbleRect[] {
  return input.turns.flatMap((_turn, turnIndex) => {
    return ([false, true] as const).map((interpreted) => {
      const column =
        input.bubbleLayout === "stacked"
          ? turnIndex
          : interpreted
            ? 1 - turnIndex
            : turnIndex;
      const row =
        input.bubbleLayout === "stacked" ? (interpreted ? 1 : 0) : turnIndex;
      return {
        turnIndex,
        interpreted,
        slotPrefix: `turns.${turnIndex}.${interpreted ? "interpreted" : "original"}`,
        x: 48 + column * 462 + (interpreted ? 10 : 0),
        y: 125 + row * 175 + (interpreted ? 5 : 0),
        width: interpreted ? 382 : 402,
        height: interpreted ? 150 : 155,
        strokeHalf: interpreted ? metrics.hairlineHalf : metrics.defaultHalf,
        mountAfterFrame: 24 + turnIndex * 56 + (interpreted ? 20 : 0),
      };
    });
  });
}

/** Creates a non-text neighbor identity for dialogue geometry diagnostics. */
export function createDialogueNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: INTERPRETED_DIALOGUE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified reveal easing diagnostics. */
export function getDialogueSlotDiagnostic(
  options: Readonly<DialogueDiagnosticOptions>,
): DialogueSlotDiagnostic | undefined {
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
        kinds: ["reveal"],
        neighbors: [motionNeighbor],
      })
    : undefined;
}

/** Samples turn-1 and turn-2 gesture amplitudes across all 180 loop frames. */
export function getDialogueTimelineFromTheme(
  theme: ResolvedVideoTheme,
): DialogueFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    const first =
      _sampleChipReveal(theme, frame, 24) *
      (1 - _sampleChipReveal(theme, frame, 64));
    const second =
      _sampleChipReveal(theme, frame, 80) *
      (1 - _sampleChipReveal(theme, frame, 120));
    return { frame, first, second };
  });
}
