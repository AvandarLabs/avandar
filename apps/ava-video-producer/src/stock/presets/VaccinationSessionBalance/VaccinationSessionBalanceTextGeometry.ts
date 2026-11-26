import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./VaccinationSessionBalance.schema";

/** Stock preset identity for Vaccination Session Balance text slots. */
export const VACCINATION_SESSION_ITEM = "vaccination-session-balance";

/** Half-width of unscaled 1 px SVG strokes in Vaccination Session Balance. */
export const SESSION_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and corner radius for session shapes. */
export type SessionThemeMetrics = {
  emphasisHalf: number;
  heavyHalf: number;
  personStrokeHalf: number;
  sessionRadius: number;
};

type SessionDosePose = {
  x: number;
  y: number;
  visible: boolean;
};

/** Carrier lid, visibility flags, and dose positions at one authored frame. */
export type SessionFramePose = {
  frame: number;
  lidX: number;
  lidY: number;
  recipientVisible: readonly boolean[];
  totalsVisible: boolean;
  doses: readonly SessionDosePose[];
};

type SessionDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"entrance" | "reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

type SessionSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getDoseDestination(
  input: Readonly<Input>,
  unit: Readonly<Input["units"][number]>,
): { destinationX: number; destinationY: number } {
  const peers = input.units.filter((item) => {
    return (
      item.outcome === unit.outcome &&
      (unit.outcome !== "administered" || item.recipientId === unit.recipientId)
    );
  });
  const position = peers.findIndex((item) => {
    return item.id === unit.id;
  });
  const recipientIndex = input.recipients.findIndex((recipient) => {
    return recipient.id === unit.recipientId;
  });
  const destinationX =
    unit.outcome === "administered"
      ? 340 + (recipientIndex % 2) * 185 + (position % 6) * 17
      : 710 + (position % 6) * 38;
  const destinationY =
    unit.outcome === "administered"
      ? 189 +
        Math.floor(recipientIndex / 2) * 90 +
        Math.floor(position / 6) * 19
      : (unit.outcome === "remaining" ? 220 : 400) +
        Math.floor(position / 6) * 30;
  return { destinationX, destinationY };
}

/** Returns scaled stroke half-widths and session corner radius. */
export function getSessionThemeMetrics(
  theme: ResolvedVideoTheme,
): SessionThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
    sessionRadius: scales.corner(24),
  };
}

/**
 * Returns the native SVG attribute view of `text.graphic.data` matching
 * `SessionTotals`' classic `<text>` attributes.
 */
export function getSessionNativeDataRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const data = theme.semantic.text.graphic.data;
  return {
    ...data,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Creates a non-text neighbor identity for session geometry diagnostics. */
export function createSessionNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: VACCINATION_SESSION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getSessionSlotDiagnostic(
  options: Readonly<SessionDiagnosticOptions>,
): SessionSlotDiagnostic | undefined {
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
  if (!motionKinds?.length || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

function _sampleDosePoses(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  listStagger: number,
  revealDuration: number,
  destinations: ReadonlyArray<{ destinationX: number; destinationY: number }>,
): SessionDosePose[] {
  return input.units.map((_unit, index) => {
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 36 + index * listStagger,
      authoredFrames: 50,
    });
    const visible =
      getMotionEasingProgressFromTheme({
        theme,
        kind: "reveal",
        frame,
        startFrame: 12 + index * listStagger,
        authoredFrames: revealDuration,
      }) > 0;
    const startX = 60 + (index % 4) * 48;
    const startY = 225 + Math.floor(index / 4) * 60;
    return {
      x: startX + (destinations[index].destinationX - startX) * progress,
      y: startY + (destinations[index].destinationY - startY) * progress,
      visible,
    };
  });
}

/** Samples carrier lid, visibility states, and dose poses over 180 frames. */
export function getSessionTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SessionFramePose[] {
  const { motion } = theme.semantic;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const listStagger = scaleStagger(motion.stagger.list);
  const revealDuration = motion.reveal.duration ?? motion.panel;
  const destinations = input.units.map((unit) => {
    return _getDoseDestination(input, unit);
  });
  return LOOP_FRAMES.map((frame) => {
    const lidT = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 16,
      authoredFrames: 20,
    });
    const recipientVisible = input.recipients.map((_recipient, index) => {
      return (
        getMotionEasingProgressFromTheme({
          theme,
          kind: "reveal",
          frame,
          startFrame: 70 + index * listStagger,
          authoredFrames: motion.word,
        }) > 0
      );
    });
    const totalsVisible =
      getMotionEasingProgressFromTheme({
        theme,
        kind: "reveal",
        frame,
        startFrame: 112,
        authoredFrames: revealDuration,
      }) > 0;
    return {
      frame,
      lidX: 245 + (200 - 245) * lidT,
      lidY: 195 + (155 - 195) * lidT,
      recipientVisible,
      totalsVisible,
      doses: _sampleDosePoses(
        input,
        theme,
        frame,
        listStagger,
        revealDuration,
        destinations,
      ),
    };
  });
}
