import type { VideoShapeScales } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import type { Input } from "./RevisionRestore.schema";

/** A rounded frame in canvas units, for example a saved version's card. */
export type RoundedFrame = {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
};

type Scales = Pick<VideoShapeScales, "corner">;

const DOCUMENT = { left: 270, top: 140, width: 420, height: 200 } as const;
/** Corner of each document surface, before the theme's corner style. */
const DOCUMENT_CORNERS = { page: 5, slate: 22 } as const;
const CARD = { left: 40, top: 382, width: 205, height: 190 } as const;
/** Distance from one card's left edge to the next one's. */
const CARD_PITCH = 225;
/** A card's corner, before the theme's corner style. */
const CARD_CORNER = 9;

/** The current document's frame. */
export function getDocumentFrame({
  surface,
  scales,
}: Readonly<{ surface: Input["surface"]; scales: Scales }>): RoundedFrame {
  return { ...DOCUMENT, radius: scales.corner(DOCUMENT_CORNERS[surface]) };
}

/** The frame of the saved version at one place in the history. */
export function getSavedCardFrame({
  index,
  scales,
}: Readonly<{ index: number; scales: Scales }>): RoundedFrame {
  return {
    ...CARD,
    left: CARD.left + index * CARD_PITCH,
    radius: scales.corner(CARD_CORNER),
  };
}

/** Distance between the first baselines of two lines in the document. */
export const LINE_PITCH = 53;

/** The history's name, which leaves the outline a lane above the cards. */
export const HISTORY_HEADING = {
  /** Left end of the text. */
  x: 40,
  /** Baseline. */
  y: 366,
  /** Widest the text may run. */
  width: 880,
  /** The one size it is set at. */
  fontSizes: [16],
  /** Lines it may take. */
  maxLines: 1,
  /** Top of the cards below it. */
  bottom: CARD.top,
} as const;

/** Ink reach above and below a baseline, as a share of the type size. */
export const INK = {
  /** Reach of capitals, accents and CJK glyphs. */
  above: 1,
  /** Reach of descenders. */
  below: 0.3,
} as const;

/** How far a hand-drawn line strays from its edge, at most. */
export const LINE_STRAY = 1.5;
