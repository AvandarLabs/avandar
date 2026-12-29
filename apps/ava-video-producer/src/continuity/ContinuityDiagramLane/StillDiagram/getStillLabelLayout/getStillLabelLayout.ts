import { TextLayout } from "../../../../scenes/layout/TextLayout";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/** The size below which a label breaks its words instead of shrinking on. */
const LEAST_FONT_SIZE = 12;

/**
 * The tightest lines that do not run into each other, and all the room a line
 * on its own needs.
 */
const LEAST_LINE_HEIGHT = 1;

/** The line height of a stage role that names none. */
const DEFAULT_LINE_HEIGHT = 1.22;

/** The lines of a label and the type they are set in. */
export type StillLabelLayout = {
  lines: string[];
  fontSize: number;
  lineHeight: number;
};

type LabelOptions = {
  label: string;
  role: Readonly<ResolvedTypeStyle>;
  room: Readonly<{ width: number; height: number }>;
  /** Whether it shrinks to stay on one line before it takes a second one. */
  isOneLine?: boolean;
};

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

/** Whether a text fits a width at a font size. */
function _makeFits({
  role,
  width,
  fontSize,
}: Readonly<{
  role: Readonly<ResolvedTypeStyle>;
  width: number;
  fontSize: number;
}>): (text: string) => boolean {
  return (text) => {
    return _getUnitWidth({ text, role }) * fontSize <= width;
  };
}

/** The label's lines at a font size, or undefined when they do not fit. */
function _tryLines({
  label,
  role,
  room,
  fontSize,
  lineHeight,
}: Readonly<
  LabelOptions & Readonly<{ fontSize: number; lineHeight: number }>
>): string[] | undefined {
  const fits = _makeFits({ role, width: room.width, fontSize });
  const words = label.split(/\s+/);
  const lines = _wrapLabel({
    words:
      fontSize > LEAST_FONT_SIZE
        ? words
        : words.flatMap((word) => {
            return _breakWord({ word, fits });
          }),
    fits,
  });
  return lines && lines.length * fontSize * lineHeight <= room.height
    ? lines
    : undefined;
}

/**
 * Sets a label of a still diagram inside its room, whatever type a theme
 * names. It keeps the theme's size while it fits, then wraps, shrinks, and at
 * last breaks its words. Used by `getStillDiagramLayout` for the label of a
 * picture and by `ResultTileWords` for the line with the total.
 */
export function getStillLabelLayout(
  options: Readonly<LabelOptions>,
): StillLabelLayout {
  const { label, role, room, isOneLine = false } = options;
  const lineHeight = Math.max(
    LEAST_LINE_HEIGHT,
    role.lineHeight ?? DEFAULT_LINE_HEIGHT,
  );
  const sizes = Array.from({ length: Math.ceil(role.fontSize) }, (_, step) => {
    return Math.max(1, role.fontSize - step);
  });
  const oneLineSize = isOneLine
    ? sizes.find((fontSize) => {
        return (
          fontSize >= LEAST_FONT_SIZE &&
          fontSize <= room.height &&
          _makeFits({ role, width: room.width, fontSize })(label)
        );
      })
    : undefined;
  if (oneLineSize !== undefined) {
    return {
      lines: [label],
      fontSize: oneLineSize,
      lineHeight: LEAST_LINE_HEIGHT,
    };
  }
  const tryLines = (fontSize: number) => {
    return _tryLines({ ...options, fontSize, lineHeight });
  };
  const fontSize = sizes.find(tryLines) ?? 1;
  return { lines: tryLines(fontSize) ?? [label], fontSize, lineHeight };
}
