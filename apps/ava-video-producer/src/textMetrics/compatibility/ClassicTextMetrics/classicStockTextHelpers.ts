import { setBoundedCacheEntry } from "../../setBoundedCacheEntry/setBoundedCacheEntry";
import { CLASSIC_SUPPORTED_STOCK_SIZES } from "./arialAdvances.constants";
import { getClassicWidthFromText } from "./getClassicWidthFromText";

/** Bounds and opt-in text normalization for classic stock labels. */
export type ClassicStockWrapOptions = {
  text: string;
  width: number;
  fontSize: number;
  maxLines: number;
  /** Split only a token wider than the slot. Ordinary words stay intact. */
  breakLongWords?: boolean;
  /** Treat plain-label hard breaks and tabs as layout spaces only. */
  normalizeWhitespace?: boolean;
};

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** Most widths kept, enough for every label of a catalog's worth of frames. */
const MAX_WIDTHS = 16384;
/**
 * Widths by font size and text. Wrapping measures every prefix of a label,
 * and every frame of a graphic wraps the same labels again.
 */
const WIDTHS = new Map<string, number>();

function _getWidthFromGrapheme({
  grapheme,
  fontSize,
}: Readonly<{
  grapheme: string;
  fontSize: number;
}>): number {
  // Sum base advances to cover fallback glyphs without charging marks or
  // joiners.
  const bases = Array.from(grapheme).filter((character) => {
    return !/[\p{Nonspacing_Mark}\p{Enclosing_Mark}\p{Default_Ignorable_Code_Point}\p{Emoji_Modifier}]/u.test(
      character,
    );
  });
  const baseWidth = bases.reduce((total, character) => {
    const factor = /\s/.test(character)
      ? 0.35
      : /[MW@#%]/.test(character)
        ? 1
        : /[ilI.,'!:|]/.test(character)
          ? 0.4
          : (character.codePointAt(0) ?? 0) > 0x024f
            ? 1.1
            : /[A-Z]/.test(character)
              ? 0.8
              : 0.7;
    return (
      total +
      Math.max(
        fontSize * factor,
        getClassicWidthFromText({ text: character, fontSize }),
      )
    );
  }, 0);
  const needsFallbackFloor =
    !bases.length ||
    /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3\ufe0f]/u.test(
      grapheme,
    );
  return Math.max(
    baseWidth,
    needsFallbackFloor ? Math.ceil(fontSize * 1.1) : 0,
  );
}

function _appendOversizedToken({
  lines,
  word,
  width,
  fontSize,
}: Readonly<{
  lines: string[];
  word: string;
  width: number;
  fontSize: number;
}>): void {
  Array.from(GRAPHEMES.segment(word)).forEach(({ segment }, index) => {
    if (getClassicStockWidthFromText({ text: segment, fontSize }) > width) {
      throw new Error("A whole grapheme cannot fit within the declared width.");
    }
    const separator = index === 0 && lines.at(-1) ? " " : "";
    const candidate = `${lines.at(-1) ?? ""}${separator}${segment}`;
    if (
      lines.length &&
      getClassicStockWidthFromText({ text: candidate, fontSize }) <= width
    ) {
      lines[lines.length - 1] = candidate;
    } else {
      lines.push(segment);
    }
  });
}

function _wrapParagraph({
  paragraph,
  width,
  fontSize,
  breakLongWords,
}: Readonly<{
  paragraph: string;
  width: number;
  fontSize: number;
  breakLongWords: boolean;
}>): string[] {
  const lines: string[] = [];
  paragraph
    .trim()
    .split(/\s+/)
    .forEach((word) => {
      if (getClassicStockWidthFromText({ text: word, fontSize }) > width) {
        if (!breakLongWords) {
          throw new Error(
            "An unbreakable word cannot fit within the declared width.",
          );
        }
        _appendOversizedToken({ lines, word, width, fontSize });
        return;
      }
      const candidate = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (
        lines.length &&
        getClassicStockWidthFromText({ text: candidate, fontSize }) <= width
      ) {
        lines[lines.length - 1] = candidate;
      } else {
        lines.push(word);
      }
    });
  return lines;
}

function _getStockLines({
  text,
  width,
  fontSize,
  breakLongWords = false,
  normalizeWhitespace = false,
}: Readonly<Omit<ClassicStockWrapOptions, "maxLines">>): string[] {
  const layoutText = normalizeWhitespace
    ? text.replace(/\s+/gu, " ").trim()
    : text;
  return layoutText.split("\n").flatMap((paragraph) => {
    return _wrapParagraph({ paragraph, width, fontSize, breakLongWords });
  });
}

/** Bounds stock labels using their frozen whole-grapheme width floors. */
export function getClassicStockWidthFromText({
  text,
  fontSize,
}: Readonly<{
  text: string;
  fontSize: number;
}>): number {
  const key = `${fontSize} ${text}`;
  const known = WIDTHS.get(key);
  if (known !== undefined) {
    return known;
  }
  const width = Array.from(GRAPHEMES.segment(text)).reduce(
    (total, { segment }) => {
      return total + _getWidthFromGrapheme({ grapheme: segment, fontSize });
    },
    0,
  );
  setBoundedCacheEntry({
    cache: WIDTHS,
    key,
    value: width,
    maxEntries: MAX_WIDTHS,
  });
  return width;
}

/**
 * Wraps complete words using conservative, deterministic Arial width estimates.
 */
export function wrapClassicStockText({
  text,
  width,
  fontSize,
  maxLines,
  breakLongWords = false,
  normalizeWhitespace = false,
}: Readonly<ClassicStockWrapOptions>): string[] {
  if (!CLASSIC_SUPPORTED_STOCK_SIZES.includes(fontSize)) {
    throw new Error("Unsupported fixed text size.");
  }
  if (
    !Number.isFinite(width) ||
    width <= 0 ||
    !Number.isInteger(maxLines) ||
    maxLines < 1 ||
    maxLines > 8
  ) {
    throw new Error(
      "Text bounds need a positive finite width and one to eight lines.",
    );
  }
  const lines = _getStockLines({
    text,
    width,
    fontSize,
    breakLongWords,
    normalizeWhitespace,
  });
  if (lines.length > maxLines) {
    throw new Error("Text cannot fit within the declared line count.");
  }
  return lines;
}

/** Returns full classic lines for overflow diagnostics without shrinking. */
export function wrapClassicStockTextWithoutLineLimit(
  options: Readonly<Omit<ClassicStockWrapOptions, "maxLines">>,
): string[] {
  wrapClassicStockText({ ...options, text: "", maxLines: 1 });
  return _getStockLines(options);
}
