import type {
  FontMetricFallbackBinding,
  FontMetricRecord,
} from "./FontMetricRecord";

/**
 * Structured failures for preflight, editors and renderers to contextualize.
 */
export type TextIssue = {
  reason:
    | "invalid-input"
    | "unsupported-instance"
    | "unsupported-feature"
    | "unsupported-geometry"
    | "unsupported-numeric-domain"
    | "unsupported-sequence"
    | "missing-glyph"
    | "word-overflow"
    | "line-overflow"
    | "height-overflow"
    | "line-overlap"
    | "limit-exceeded";
  fontId?: string;
  instanceId?: string;
  codepoint?: number;
  start?: number;
  end?: number;
  word?: string;
  available?: number;
  required?: number;
  field?: string;
  requiredBounds?: TextBounds;
  /** Measured lower bounds when the complete layout cannot be resolved. */
  knownBounds?: TextBounds;
  requiredWidth?: number;
  requiredHeight?: number;
  requiredLines?: number;
};

/** Pure geometry either succeeds completely or names every measured failure. */
export type Result<Value> =
  | { ok: true; value: Value }
  | { ok: false; issues: TextIssue[] };

/** Pixel coordinates use a downward-positive y axis, including signed ink. */
export type TextBounds = {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
  width: number;
  height: number;
};

/** Exact bundled glyph source for a renderer to paint at its actual weight. */
export type TextFontSource = {
  fontId: string;
  instanceId: string;
  weight: number;
  assetSha256: string;
  metricsSha256?: string;
  algorithmVersion: string;
};

/** Deterministic default Unicode casing for English and und text. */
export type TextTransform = "none" | "uppercase" | "lowercase" | "capitalize";

/**
 * The registry supplies resolved records. The calculation never loads assets.
 */
export type TextStyle = {
  profile: "generic";
  font: Readonly<FontMetricRecord>;
  metricsSha256?: string;
  fallbacks?: ReadonlyArray<
    Readonly<{
      binding: Readonly<FontMetricFallbackBinding>;
      font: Readonly<FontMetricRecord>;
    }>
  >;
  fontSize: number;
  lineHeight: number;
  tracking: number;
  figures?: "normal" | "tabular";
  textTransform?: TextTransform;
  features?: Readonly<
    Partial<{
      kerning: boolean;
      ligatures: boolean;
      contextualAlternates: boolean;
      opticalSizing: boolean;
      synthesis: boolean;
    }>
  >;
};

/**
 * One display grapheme and its original half-open UTF16 source range.
 * Glyphs expanded from one authored grapheme share that complete range.
 */
export type TextGrapheme = {
  text: string;
  start: number;
  end: number;
  x: number;
  advance: number;
  glyphId: number | null;
  inkBounds: TextBounds | null;
  source: TextFontSource;
};

/**
 * Baseline-relative geometry used for text, carets, highlights and wrapping.
 */
export type TextRun = {
  originalText: string;
  text: string;
  graphemes: TextGrapheme[];
  fontSize: number;
  lineHeight: number;
  tracking: number;
  /** Normalized numeric mode used to select the run's actual glyphs. */
  figures: "normal" | "tabular";
  textTransform: TextTransform;
  advance: number;
  ascender: number;
  descender: number;
  capHeight: number;
  inkBounds: TextBounds | null;
  bounds: TextBounds;
  source: TextFontSource;
  algorithmVersion: string;
};

/**
 * Explicit wrapping policy. Literal whitespace and newlines are the default.
 */
export type TextLayoutConstraints = {
  width: number;
  height?: number;
  maxLines: number;
  normalizeWhitespace?: boolean;
  breakLongWords?: boolean;
  /**
   * Preserve word-plus-whitespace tokens and fixed alphabetic baseline steps.
   */
  preserveTokens?: boolean;
};

/** A wrapped line retains authored offsets even after NFC and normalization. */
export type TextLayoutLine = {
  text: string;
  start: number;
  end: number;
  baseline: number;
  run: TextRun;
  bounds: TextBounds;
};

/**
 * One deterministic size and block geometry shared by drawing and preflight.
 */
export type TextLayout = {
  originalText: string;
  fontSize: number;
  lines: TextLayoutLine[];
  bounds: TextBounds;
  inkBounds: TextBounds | null;
  width: number;
  height: number;
  algorithmVersion: string;
};

/**
 * Advisory envelope across precisely the supplied styles, including failures.
 */
export type TextEnvelope = {
  /** False means one or more styles lack reliable complete geometry. */
  complete: boolean;
  bounds: TextBounds;
  width: number;
  height: number;
  maxLines: number;
  layouts: Array<{ styleIndex: number; layout: TextLayout }>;
  failures: Array<{ styleIndex: number; issues: TextIssue[] }>;
};
