/** Inputs for the frozen conservative Arial and Courier width policy. */
type WidthOptions = { text: string; fontSize: number; mono?: boolean };
/** Bounds and opt-in text normalization for classic stock labels. */
type StockWrapOptions = {
  text: string;
  width: number;
  fontSize: number;
  maxLines: number;
  /** Split only a token wider than the slot. Ordinary words stay intact. */
  breakLongWords?: boolean;
  /** Treat plain-label hard breaks and tabs as layout spaces only. */
  normalizeWhitespace?: boolean;
};
/** Authored box and readable size range for classic stage fitting. */
type StageFitOptions = {
  lines: string[];
  width: number;
  height: number;
  requested?: number;
  minimum?: number;
};

/** Upper Arial regular/bold advances, rounded up to 0.001em. */
const ARIAL_ADVANCES: Readonly<Record<string, number>> = {
  " ": 0.278,
  "!": 0.334,
  '"': 0.475,
  "#": 0.557,
  $: 0.557,
  "%": 0.89,
  "&": 0.723,
  "'": 0.238,
  "(": 0.334,
  ")": 0.334,
  "*": 0.39,
  "+": 0.584,
  ",": 0.278,
  "-": 0.334,
  ".": 0.278,
  "/": 0.278,
  "0": 0.557,
  "1": 0.557,
  "2": 0.557,
  "3": 0.557,
  "4": 0.557,
  "5": 0.557,
  "6": 0.557,
  "7": 0.557,
  "8": 0.557,
  "9": 0.557,
  ":": 0.334,
  ";": 0.334,
  "<": 0.584,
  "=": 0.584,
  ">": 0.584,
  "?": 0.611,
  "@": 1.016,
  A: 0.723,
  B: 0.723,
  C: 0.723,
  D: 0.723,
  E: 0.667,
  F: 0.611,
  G: 0.778,
  H: 0.723,
  I: 0.278,
  J: 0.557,
  K: 0.723,
  L: 0.611,
  M: 0.834,
  N: 0.723,
  O: 0.778,
  P: 0.667,
  Q: 0.778,
  R: 0.723,
  S: 0.667,
  T: 0.611,
  U: 0.723,
  V: 0.667,
  W: 0.944,
  X: 0.667,
  Y: 0.667,
  Z: 0.611,
  "[": 0.334,
  "\\": 0.278,
  "]": 0.334,
  "^": 0.584,
  _: 0.557,
  "`": 0.334,
  a: 0.557,
  b: 0.611,
  c: 0.557,
  d: 0.611,
  e: 0.557,
  f: 0.334,
  g: 0.611,
  h: 0.611,
  i: 0.278,
  j: 0.278,
  k: 0.557,
  l: 0.278,
  m: 0.89,
  n: 0.611,
  o: 0.611,
  p: 0.611,
  q: 0.611,
  r: 0.39,
  s: 0.557,
  t: 0.334,
  u: 0.611,
  v: 0.557,
  w: 0.778,
  x: 0.557,
  y: 0.557,
  z: 0.5,
  "{": 0.39,
  "|": 0.28,
  "}": 0.39,
  "~": 0.584,
};

/**
 * Bounds Arial regular/600-weight or Courier advances without loading fonts.
 */
function _width({
  text,
  fontSize,
  mono = false,
}: Readonly<WidthOptions>): number {
  if (!Number.isFinite(fontSize) || fontSize <= 0) {
    throw new Error("Text measurement requires a positive finite font size.");
  }
  return Array.from(text).reduce((total, character) => {
    const isCourierGlyph =
      (character.codePointAt(0) ?? 0) < 128 || character === "→";
    const advance = mono
      ? isCourierGlyph
        ? 0.601
        : 1.1
      : (ARIAL_ADVANCES[character] ?? 1.1);
    // Pixel rounding covers advances at the supported small font sizes.
    return total + Math.ceil(fontSize * advance);
  }, 0);
}

/** Fixed steps admitted by classic stock label contracts. */
const SUPPORTED_SIZES: number[] = [12, 14, 16, 18, 20, 24, 28, 32];

/** Whole grapheme segmentation used by classic stock wrapping. */
const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** A stock paragraph and its wrapping constraints. */
type WrapParagraphOptions = {
  paragraph: string;
  width: number;
  fontSize: number;
  breakLongWords: boolean;
};

/** Bounds complete stock graphemes without charging combining marks twice. */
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
      total + Math.max(fontSize * factor, _width({ text: character, fontSize }))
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
/** Adds classic stock grapheme widths for a candidate line. */
function _estimateWidth({
  text,
  fontSize,
}: Readonly<{
  text: string;
  fontSize: number;
}>): number {
  return Array.from(GRAPHEMES.segment(text)).reduce((total, { segment }) => {
    return total + _getWidthFromGrapheme({ grapheme: segment, fontSize });
  }, 0);
}

/** Mutable output lines and the oversized stock token appended to them. */
type AppendOversizedTokenOptions = {
  lines: string[];
  word: string;
  width: number;
  fontSize: number;
};

/** Appends whole graphemes to the mutable stock line buffer. */
function _appendOversizedToken({
  lines,
  word,
  width,
  fontSize,
}: Readonly<AppendOversizedTokenOptions>): void {
  Array.from(GRAPHEMES.segment(word)).forEach(({ segment }, index) => {
    if (_estimateWidth({ text: segment, fontSize }) > width) {
      throw new Error("A whole grapheme cannot fit within the declared width.");
    }
    const separator = index === 0 && lines.at(-1) ? " " : "";
    const candidate = `${lines.at(-1) ?? ""}${separator}${segment}`;
    if (
      lines.length &&
      _estimateWidth({ text: candidate, fontSize }) <= width
    ) {
      lines[lines.length - 1] = candidate;
    } else {
      lines.push(segment);
    }
  });
}
/** Wraps one stock paragraph while retaining its empty-line behavior. */
function _wrapParagraph({
  paragraph,
  width,
  fontSize,
  breakLongWords,
}: Readonly<WrapParagraphOptions>): string[] {
  const lines: string[] = [];
  paragraph
    .trim()
    .split(/\s+/)
    .forEach((word) => {
      if (_estimateWidth({ text: word, fontSize }) > width) {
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
        _estimateWidth({ text: candidate, fontSize }) <= width
      ) {
        lines[lines.length - 1] = candidate;
      } else {
        lines.push(word);
      }
    });
  return lines;
}

/**
 * Wraps complete words using conservative, deterministic Arial width estimates.
 */
function _wrapStockText({
  text,
  width,
  fontSize,
  maxLines,
  breakLongWords = false,
  normalizeWhitespace = false,
}: Readonly<StockWrapOptions>): string[] {
  if (!SUPPORTED_SIZES.includes(fontSize)) {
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
/** Wraps stock paragraphs without imposing a line-capacity limit. */
function _getStockLines({
  text,
  width,
  fontSize,
  breakLongWords = false,
  normalizeWhitespace = false,
}: Readonly<Omit<StockWrapOptions, "maxLines">>): string[] {
  const layoutText = normalizeWhitespace
    ? text.replace(/\s+/gu, " ").trim()
    : text;
  const lines = layoutText.split("\n").flatMap((paragraph) => {
    return _wrapParagraph({ paragraph, width, fontSize, breakLongWords });
  });
  return lines;
}

/** Returns full classic lines for overflow diagnostics without shrinking. */
function _wrapStockTextWithoutLineLimit(
  options: Readonly<Omit<StockWrapOptions, "maxLines">>,
): string[] {
  _wrapStockText({ ...options, text: "", maxLines: 1 });
  return _getStockLines(options);
}
/**
 * Conservative width estimate, used for a stable font size before rendering.
 */
function _stageTextUnits(text: string): number {
  return Array.from(text).reduce((sum, character) => {
    return (
      sum +
      (/[\s.,:;!'|ilI]/.test(character)
        ? 0.3
        : /[MW@%]/.test(character)
          ? 0.95
          : character.codePointAt(0)! > 0x2ff
            ? 1
            : 0.62)
    );
  }, 0);
}
type StageWrapOptions = {
  text: string;
  maxWidth: number;
  fontSize: number;
};
/** Wraps text into estimated-width lines for scene layout. */
function _wrapStageText({
  text,
  maxWidth,
  fontSize,
}: Readonly<StageWrapOptions>): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return [];
  }
  const result: string[] = [];
  let line = "";
  for (const word of words) {
    if (_stageTextUnits(word) * fontSize > maxWidth) {
      throw new Error(`Word is too long for the available text width: ${word}`);
    }
    const candidateLine = line ? `${line} ${word}` : word;
    if (line && _stageTextUnits(candidateLine) * fontSize > maxWidth) {
      result.push(line);
      line = word;
    } else {
      line = candidateLine;
    }
  }
  if (line) {
    result.push(line);
  }
  return result;
}
/** Wrapped lines and the font size they fit at. */
type FittedLines = {
  fontSize: number;
  lines: string[];
};
/** Returns wrapped lines and a font size that fit the scene text box. */
function _fitStageTextLines({
  lines,
  width,
  height,
  requested = 92,
  minimum = 40,
}: Readonly<StageFitOptions>): FittedLines {
  if (!Number.isFinite(requested)) {
    throw new Error("fontSize must be finite");
  }
  if (requested < minimum || requested > 160) {
    throw new Error(`fontSize must be from ${minimum} to 160`);
  }
  for (let size = requested; size >= minimum; size -= 1) {
    try {
      const wrapped = lines.flatMap((line) => {
        return _wrapStageText({
          text: line,
          maxWidth: width,
          fontSize: size,
        });
      });
      if (wrapped.length && wrapped.length * size * 1.22 <= height) {
        return { fontSize: size, lines: wrapped };
      }
    } catch {
      // Retry at a smaller fixed size.
    }
  }
  throw new Error(
    "Text cannot fit legibly; shorten the copy or split it across scenes",
  );
}

/** Frozen classic measurement policies for legacy stock and stage layouts. */
export const ClassicTextMetrics = {
  /** Bounds Arial or Courier advances with per-code-point pixel rounding. */
  width: _width,
  /** Wraps stock labels with the classic size steps and grapheme floors. */
  wrapStockText: _wrapStockText,
  /** Bounds stock labels using their frozen whole-grapheme floors. */
  stockWidth: _estimateWidth,
  /** Returns complete stock lines for numeric overflow diagnostics. */
  wrapStockTextWithoutLineLimit: _wrapStockTextWithoutLineLimit,
  /** Estimates stage text width using the separate classic stage policy. */
  stageTextUnits: _stageTextUnits,
  /** Wraps stage words using classic estimated units. */
  wrapStageText: _wrapStageText,
  /** Fits stage lines at one-pixel steps with classic line height. */
  fitStageTextLines: _fitStageTextLines,
};
