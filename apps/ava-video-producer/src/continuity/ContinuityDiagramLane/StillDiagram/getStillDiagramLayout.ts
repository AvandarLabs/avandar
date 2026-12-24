import { TextLayout } from "../../../scenes/layout/TextLayout";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { ContinuityAnchor } from "../../continuitySchema/continuitySchema";

/** The most of a card's inner height its label may take from the picture. */
const LABEL_SHARE = 0.3;
/** The size below which a label breaks its words instead of shrinking on. */
const LEAST_FONT_SIZE = 12;

/** The line height of a stage role that names none. */
const DEFAULT_LINE_HEIGHT = 1.22;

/** Where a still diagram's label and picture stand inside its card. */
export type StillDiagramLayout = Readonly<{
  label: Readonly<{
    lines: string[];
    /** The label's top, in pixels from the card's. */
    y: number;
    fontSize: number;
    lineHeight: number;
  }>;
  /** Room for the picture, in pixels from the card's corner. */
  picture: ContinuityAnchor;
}>;

type LayoutOptions = Readonly<{
  label: string;
  role: Readonly<ResolvedTypeStyle>;
  card: Readonly<{ width: number; height: number }>;
  /** Room at the card's sides, and between the label and the picture. */
  padding: Readonly<{ x: number; y: number }>;
  gap: number;
}>;

/** A line's width at a font size of 1, letter spacing included. */
function _getUnitWidth({
  text,
  role,
}: Readonly<{ text: string; role: Readonly<ResolvedTypeStyle> }>): number {
  try {
    const run = TextLayout.measureTextRun({
      text,
      fontSize: role.fontSize,
      role,
    });
    if (run) {
      return run.bounds.width / role.fontSize;
    }
  } catch {
    // A character the face does not hold is drawn in a fallback face, which
    // the estimate below covers.
  }
  return (
    TextLayout.textUnits(text) +
    Math.max(0, role.letterSpacing ?? 0) * Array.from(text).length
  );
}

/** Splits a word into pieces that each fit a line. */
function _breakWord({
  word,
  fits,
}: Readonly<{ word: string; fits: (text: string) => boolean }>): string[] {
  return Array.from(word).reduce<string[]>((pieces, character) => {
    const current = pieces.at(-1);
    return current !== undefined && fits(current + character)
      ? [...pieces.slice(0, -1), current + character]
      : [...pieces, character];
  }, []);
}

/** Fills lines with words, or returns undefined when a word is too long. */
function _wrapLabel({
  words,
  fits,
}: Readonly<{ words: readonly string[]; fits: (text: string) => boolean }>):
  | string[]
  | undefined {
  return words.every(fits)
    ? words.reduce<string[]>((lines, word) => {
        const current = lines.at(-1);
        return current !== undefined && fits(`${current} ${word}`)
          ? [...lines.slice(0, -1), `${current} ${word}`]
          : [...lines, word];
      }, [])
    : undefined;
}

/**
 * Places a still diagram's label above its picture inside one card, so that
 * neither can leave it, whatever type a theme sets. The label keeps the theme's
 * size while it fits its share of the card. It then wraps, shrinks, and at last
 * breaks its words.
 */
export function getStillDiagramLayout({
  label,
  role,
  card,
  padding,
  gap,
}: LayoutOptions): StillDiagramLayout {
  const width = card.width - 2 * padding.x;
  const height = card.height - 2 * padding.y;
  const room = height * LABEL_SHARE;
  // Tighter lines than the type itself would run into each other.
  const lineHeight = Math.max(1, role.lineHeight ?? DEFAULT_LINE_HEIGHT);
  const words = label.split(/\s+/);
  const tryFit = (fontSize: number): string[] | undefined => {
    const fits = (text: string) => {
      return _getUnitWidth({ text, role }) * fontSize <= width;
    };
    const lines = _wrapLabel({
      words:
        fontSize > LEAST_FONT_SIZE
          ? words
          : words.flatMap((word) => {
              return _breakWord({ word, fits });
            }),
      fits,
    });
    return lines && lines.length * fontSize * lineHeight <= room
      ? lines
      : undefined;
  };
  const sizes = Array.from({ length: Math.ceil(role.fontSize) }, (_, step) => {
    return Math.max(1, role.fontSize - step);
  });
  const fontSize = sizes.find(tryFit) ?? 1;
  const lines = tryFit(fontSize) ?? [label];
  const labelHeight = lines.length * fontSize * lineHeight;
  return {
    label: { lines, y: padding.y, fontSize, lineHeight },
    picture: {
      x: padding.x,
      y: padding.y + labelHeight + gap,
      width,
      height: height - labelHeight - gap,
    },
  };
}
