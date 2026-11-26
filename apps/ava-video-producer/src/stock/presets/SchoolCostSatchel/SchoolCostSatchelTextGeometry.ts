import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SchoolCostSatchel.schema";

/** Stock preset identity for School Cost Satchel text slots. */
export const SATCHEL_ITEM = "school-cost-satchel";

/** Half of the 1 px SVG stroke used on worksurface and bracket lines. */
export const SATCHEL_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke halves and bag corner radius from the active theme. */
export type SatchelThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  personStrokeHalf: number;
  bagCorner: number;
};

/** Ordered expense metadata preserving original input index and timing cues. */
export type SatchelOrderedExpense = {
  expense: Input["expenses"][number];
  originalIndex: number;
  orderedIndex: number;
  targetX: number;
  startFrame: number;
  revealFrame: number;
};

/** Unpacked expense object pose and amount mount state at one loop frame. */
export type SatchelExpensePose = {
  originalIndex: number;
  orderedIndex: number;
  object: Input["expenses"][number]["object"];
  targetX: number;
  travel: number;
  x: number;
  y: number;
  objectVisible: boolean;
  amountsMounted: boolean;
};

/** Satchel opening, total reveal, and expense poses at one loop frame. */
export type SatchelFramePose = {
  frame: number;
  opening: number;
  revealOpacity: number;
  expenses: readonly SatchelExpensePose[];
};

type MotionKind = "entrance" | "travel" | "reveal";

type SatchelDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: readonly MotionKind[];
};

type SatchelSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

/** Returns scaled stroke halves and satchel corner radius from the theme. */
export function getSatchelThemeMetrics(
  theme: ResolvedVideoTheme,
): SatchelThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personStrokeHalf: (scales.stroke(2.5) / 2) * (70 / 48),
    bagCorner: scales.corner(7),
  };
}

/** Creates a non-text neighbor identity for satchel geometry diagnostics. */
export function createSatchelNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SATCHEL_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified easing diagnostics for one slot. */
export function getSatchelSlotDiagnostic(
  options: Readonly<SatchelDiagnosticOptions>,
): SatchelSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor, motionKinds } =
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

/** Returns expenses in display order with original input indices and cues. */
export function getSatchelOrderedExpenses(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SatchelOrderedExpense[] {
  const indexed = input.expenses.map((expense, originalIndex) => {
    return { expense, originalIndex };
  });
  const ordered =
    input.unpackOrder === "largest-first"
      ? [...indexed].sort((left, right) => {
          return right.expense.amount - left.expense.amount;
        })
      : indexed;
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const stagger = scales.scaleStagger(9);
  const divisor = Math.max(1, ordered.length - 1);
  return ordered.map((entry, orderedIndex) => {
    return {
      expense: entry.expense,
      originalIndex: entry.originalIndex,
      orderedIndex,
      targetX: 380 + orderedIndex * (490 / divisor),
      startFrame: 38 + orderedIndex * stagger,
      revealFrame: 62 + orderedIndex * stagger,
    };
  });
}

/** Samples satchel opening, expense travel arcs, and total reveal on 0..179. */
export function getSatchelTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SatchelFramePose[] {
  const ordered = getSatchelOrderedExpenses(input, theme);
  const revealDuration =
    theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const opening = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 24,
      authoredFrames: 14,
    });
    const revealOpacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 108,
      authoredFrames: revealDuration,
    });
    const expenses = ordered.map((item) => {
      const travel = getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: item.startFrame,
        authoredFrames: 24,
      });
      return {
        originalIndex: item.originalIndex,
        orderedIndex: item.orderedIndex,
        object: item.expense.object,
        targetX: item.targetX,
        travel,
        x: _mix(travel, 285, item.targetX),
        y: _mix(travel, 263, 270) - Math.sin(travel * Math.PI) * 70,
        objectVisible: frame >= item.startFrame,
        amountsMounted: frame >= item.revealFrame,
      };
    });
    return { frame, opening, revealOpacity, expenses };
  });
}
