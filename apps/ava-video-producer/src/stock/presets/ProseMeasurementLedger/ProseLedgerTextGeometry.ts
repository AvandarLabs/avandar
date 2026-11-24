import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ProseMeasurementLedger.schema";

/** Stock preset identity for Prose Measurement Ledger slots and neighbors. */
export const PROSE_LEDGER_ITEM = "prose-measurement-ledger";
/** Authored fixed font size of the measured source sentence run. */
export const SENTENCE_FONT_SIZE = 16;
/** Left origin of the measured source sentence and top headings. */
export const SENTENCE_X = 52;
/** Alphabetic baseline of the first line of the source sentence. */
export const SENTENCE_Y = 140;
/** Authored wrapping width of the source sentence (908 - 52). */
export const SENTENCE_WIDTH = 856;
/** Fixed baseline step between wrapped lines of the source sentence. */
export const SENTENCE_LINE_STEP = 25;
/** Fixed gap beyond `SENTENCE_FONT_SIZE` yielding `SENTENCE_LINE_STEP`. */
export const SENTENCE_LINE_GAP = SENTENCE_LINE_STEP - SENTENCE_FONT_SIZE;
/** Maximum source sentence lines clearing the moving-caption rail at y 216. */
export const SENTENCE_MAX_LINES = 3;
/** Vertical offset of semantic-span underlines below the line baseline. */
export const SENTENCE_UNDERLINE_OFFSET_Y = 6;
/** Half of the default 1 px stroke on source-span underline paths. */
export const SENTENCE_UNDERLINE_HALF_STROKE = 0.5;
/** Width of each semantic observation card. */
export const OBSERVATION_BOX_WIDTH = 268;
/** Height of each semantic observation card. */
export const OBSERVATION_BOX_HEIGHT = 100;
/** Unscaled authored corner radius of each `ObservationFrame` card. */
export const OBSERVATION_BOX_RADIUS = 6;
/** Half of the default 1 px stroke on `ObservationFrame` borders. */
export const OBSERVATION_HALF_STROKE = 0.5;
/** Horizontal text inset inside each `ObservationFrame` card. */
export const OBSERVATION_TEXT_INSET_X = 12;
/** Vertical baseline offset of the settled role caption inside a card. */
export const OBSERVATION_LABEL_OFFSET_Y = 20;
/** Vertical baseline offset of the settled extracted value inside a card. */
export const OBSERVATION_VALUE_OFFSET_Y = 49;
/** Authored wrapping width of observation captions and values. */
export const OBSERVATION_TEXT_WIDTH = 244;
/** Vertical offset of the moving caption above the traveling value baseline. */
export const OBSERVATION_MOVING_OFFSET_Y = -22;
/** Starting baseline y of every traveling fragment before descent. */
export const TRAVEL_ORIGIN_Y = 238;
/** Rightmost starting x allowed for a traveling fragment rail. */
export const TRAVEL_ORIGIN_MAX_X = 664;
/** Outer top edge of the first row of observation cards (315 - 0.5). */
export const OBSERVATION_TOP_OUTER_Y = 314.5;
/** Outer bottom edge of the second observation card row (425 + 100 + 0.5). */
export const OBSERVATION_BOTTOM_OUTER_Y = 525.5;

const DESCENT_START_OFFSET = 3;
const DESCENT_DURATION_FRAMES = 5;
const MOVING_CAPTION_FADE_OFFSET = 7;
const MOVING_CAPTION_FADE_FRAMES = 1;
const SETTLED_CAPTION_START_OFFSET = 8;

/** Unsupported geometry diagnostic fields shared by prose ledger slots. */
export type ProseLedgerDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Fragment enriched with half-open sentence UTF-16 content span bounds. */
export type ProseFragmentSpan = Input["fragments"][number] & {
  start: number;
  end: number;
};

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  neighbor: TextSlotIdentity;
  includeBox?: boolean;
  includeShape?: boolean;
  includeTravel?: boolean;
  includeTempo?: boolean;
};

/** Returns the top-left origin of observation card `index` (0..5). */
export function getProseObservationBoxOrigin(index: number): {
  x: number;
  y: number;
} {
  return {
    x: 52 + (index % 3) * 294,
    y: 315 + Math.floor(index / 3) * 110,
  };
}

/** Returns the 1 px stroke-inset interior rectangle of one observation card. */
export function getProseObservationBoxBounds(
  boxX: number,
  boxY: number,
): StockTextRectangle {
  return {
    x: boxX + OBSERVATION_HALF_STROKE,
    y: boxY + OBSERVATION_HALF_STROKE,
    width: OBSERVATION_BOX_WIDTH - OBSERVATION_HALF_STROKE * 2,
    height: OBSERVATION_BOX_HEIGHT - OBSERVATION_HALF_STROKE * 2,
  };
}

/** Creates a canonical non-text neighbor identity for prose ledger issues. */
export function createProseLedgerNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PROSE_LEDGER_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Computes each fragment's sentence-wide UTF-16 content range in order. */
export function getProseFragmentSpans(
  input: Readonly<Input>,
): ProseFragmentSpan[] {
  let offset = 0;
  return input.fragments.map((fragment) => {
    const start = offset + fragment.contentStart;
    const end = offset + fragment.contentEnd;
    offset += fragment.text.length;
    return { ...fragment, start, end };
  });
}

/**
 * Returns a `scale-arrive` diagnostic when slow `motion.tempo` extends
 * fragment descent or moving-caption fadeout past the settled caption cue.
 */
export function getProseObservationTempoDiagnostic(
  theme: ResolvedVideoTheme,
  neighbors: readonly TextSlotIdentity[],
): ProseLedgerDiagnostic | undefined {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const descentEnd =
    DESCENT_START_OFFSET + scales.scale(DESCENT_DURATION_FRAMES);
  const movingFadeEnd =
    MOVING_CAPTION_FADE_OFFSET + scales.scale(MOVING_CAPTION_FADE_FRAMES);
  if (
    descentEnd <= SETTLED_CAPTION_START_OFFSET &&
    movingFadeEnd <= SETTLED_CAPTION_START_OFFSET
  ) {
    return undefined;
  }
  return {
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField: "motion.tempo",
    unsupportedNeighbors: neighbors,
  };
}

/**
 * Resolves rough-box, rough-shape, motion-easing, and tempo diagnostics for
 * one prose ledger slot producer.
 */
export function getProseSlotDiagnostic({
  theme,
  neighbor,
  includeBox = false,
  includeShape = false,
  includeTravel = false,
  includeTempo = false,
}: Readonly<SlotDiagnosticOptions>): ProseLedgerDiagnostic | undefined {
  if (includeBox && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [neighbor],
    };
  }
  if (includeShape && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [neighbor],
    };
  }
  const kinds: Array<"travel" | "reveal"> = includeTravel
    ? ["travel", "reveal"]
    : ["reveal"];
  const easingDiagnostic = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds,
    neighbors: [neighbor],
  });
  return (
    easingDiagnostic ??
    (includeTempo
      ? getProseObservationTempoDiagnostic(theme, [neighbor])
      : undefined)
  );
}
