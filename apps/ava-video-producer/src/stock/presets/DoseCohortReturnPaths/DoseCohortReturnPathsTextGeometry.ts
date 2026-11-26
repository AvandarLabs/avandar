import { propEq } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./DoseCohortReturnPaths.schema";

/** Stock preset identity for Dose Cohort Return Paths text slots. */
export const DOSE_COHORT_ITEM = "dose-cohort-return-paths";

/** Half-width of unscaled 1 px SVG strokes in Dose Cohort Return Paths. */
export const DOSE_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths for Dose Cohort Return Paths geometry. */
export type DoseThemeMetrics = Readonly<{
  personHalf: number;
}>;

/** Visit column shifts and participant positions sampled at one frame. */
export type DoseFramePose = Readonly<{
  frame: number;
  visitShifts: readonly number[];
  personXs: readonly number[];
}>;

/** Geometry diagnostic fields attached to a dose cohort text slot. */
export type DoseSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type DoseDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type VisitState = Input["participants"][number]["records"][number]["state"];

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});
const PERSON_GLYPH_SCALE = 25 / 48;
const PERSON_BASE_STROKE = 2.5;
const SLASH_OUTSET = DOSE_UNIT_HALF_STROKE / Math.SQRT2;
const NOT_DUE_HORIZONTAL_MITER = DOSE_UNIT_HALF_STROKE / Math.tan(Math.PI / 8);
const RECORDED_JOIN_MITER =
  DOSE_UNIT_HALF_STROKE / Math.sin(Math.atan2(9, 8) / 2 + Math.PI / 8);
const UNKNOWN_JOIN_OUTSET = DOSE_UNIT_HALF_STROKE * 1.15;

function _getPersonXAtFrame(
  input: Readonly<Input>,
  participant: Input["participants"][number],
  personIndex: number,
  frame: number,
  theme: ResolvedVideoTheme,
): number {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const hero = theme.semantic.motion.hero;
  return input.visits.reduce((position, visit, visitIndex) => {
    const state = participant.records.find(propEq("visitId", visit.id))?.state;
    if (state !== "recorded") {
      return position;
    }
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame:
        30 + visitIndex * scaleStagger(18) + personIndex * scaleStagger(2),
      authoredFrames: hero,
    });
    return position + (380 + visitIndex * 155 - position) * progress;
  }, 285);
}

/** Returns the count of participants with a recorded state for `visitId`. */
export function getDoseRecordedCount(
  input: Readonly<Input>,
  visitId: string,
): number {
  return input.participants.filter((person) => {
    return person.records.some((record) => {
      return record.visitId === visitId && record.state === "recorded";
    });
  }).length;
}

/** Returns exact stroked bounds for one `VisitMark` glyph at `(x, y)`. */
export function getDoseVisitMarkBox(
  state: VisitState,
  x: number,
  y: number,
): StockObstacleBox {
  const half = DOSE_UNIT_HALF_STROKE;
  if (state === "recorded") {
    return {
      xMin: x - 6 - SLASH_OUTSET,
      xMax: x + 6 + SLASH_OUTSET,
      yMin: y - 5 - SLASH_OUTSET,
      yMax: y + 4 + Math.max(half * Math.SQRT2, RECORDED_JOIN_MITER),
    };
  }
  if (state === "missed") {
    return {
      xMin: x - 5 - SLASH_OUTSET,
      xMax: x + 5 + SLASH_OUTSET,
      yMin: y - 5 - SLASH_OUTSET,
      yMax: y + 5 + SLASH_OUTSET,
    };
  }
  if (state === "not-due") {
    return {
      xMin: x - 5 - NOT_DUE_HORIZONTAL_MITER,
      xMax: x + 5 + NOT_DUE_HORIZONTAL_MITER,
      yMin: y - 5 - half,
      yMax: y + 5 + half,
    };
  }
  return {
    xMin: x - 5 - UNKNOWN_JOIN_OUTSET,
    xMax: x + 5 + UNKNOWN_JOIN_OUTSET,
    yMin: y - 6.5 - half,
    yMax: y + 7,
  };
}

/** Returns scaled stroke half-widths from the active theme. */
export function getDoseThemeMetrics(
  theme: ResolvedVideoTheme,
): DoseThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    personHalf: (scales.stroke(PERSON_BASE_STROKE) / 2) * PERSON_GLYPH_SCALE,
  };
}

/** Creates a non-text neighbor identity for dose geometry diagnostics. */
export function createDoseNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: DOSE_COHORT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified travel easing diagnostics. */
export function getDoseSlotDiagnostic(
  options: Readonly<DoseDiagnosticOptions>,
): DoseSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor } = options;
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples visit column shifts and participant positions across 180 frames. */
export function getDoseTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): DoseFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  return LOOP_FRAMES.map((frame) => {
    const visitShifts = input.visits.map((_visit, index) => {
      const progress = getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 24 + index * scaleStagger(18),
        authoredFrames: 24,
      });
      return 35 * (1 - progress);
    });
    const personXs = input.participants.map((participant, index) => {
      return _getPersonXAtFrame(input, participant, index, frame, theme);
    });
    return { frame, visitShifts, personXs };
  });
}
