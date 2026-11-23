/** Integer font-unit bounds with positive y upward. Empty outlines are null. */
export type FontGlyphMetrics = {
  glyphId: number;
  advance: number;
  bounds: { xMin: number; yMin: number; xMax: number; yMax: number } | null;
};

/** Original signed table values for auditing selected vertical geometry. */
type VerticalTableMetrics = {
  ascender: number;
  descender: number;
  lineGap: number;
};

/**
 * Generated per-instance geometry for pure text layout and registry consumers.
 * All distances are integer font units. Top-level descent is positive;
 * original OS/2 and hhea descents retain their signed table representation.
 * Glyph map keys are decimal Unicode code points, not glyph IDs.
 */
export type FontMetricRecord = {
  role: "primary" | "symbolFallback";
  schemaVersion: number;
  algorithmVersion: string;
  generatorVersion: string;
  fontId: string;
  instanceId: string;
  assetSha256: string;
  sourceSha256: string;
  weight: number;
  style: "normal";
  axes: Record<string, number>;
  features: {
    kerning: boolean;
    ligatures: boolean;
    contextualAlternates: boolean;
    opticalSizing: boolean;
    tabular: boolean;
    gsub: string[];
  };
  unitsPerEm: number;
  ascender: number;
  descender: number;
  lineGap: number;
  capHeight: number;
  xHeight: number;
  /** OpenType post top coordinate (positive up) and positive thickness. */
  underline?: { position: number; thickness: number };
  verticalMetricSource: "OS/2" | "hhea";
  verticalTables: {
    os2: VerticalTableMetrics & {
      useTypoMetrics: boolean;
      winAscent: number;
      winDescent: number;
    };
    hhea: VerticalTableMetrics;
  };
  glyphs: Record<string, FontGlyphMetrics>;
  /** Numeric feature maps also retain substituted punctuation and spaces. */
  numericVariants: {
    normal: { glyphs: Record<string, FontGlyphMetrics> };
    tabular: {
      mode: "tnum" | "inherent";
      glyphs: Record<string, FontGlyphMetrics>;
    };
  };
  coverage: {
    repertoireVersion: number;
    codepoints: number[];
    excludedCodepoints: number[];
    legacyOnlyCodepoints: number[];
  };
  license: { identifier: string; noticePath: string; sourceSha256: string };
  provenance: { revision: string; sourceUrl: string; familyName: string };
};

/**
 * A generated manifest route for one absent primary glyph. Layout, loading and
 * rendering select this exact fallback instance, including its actual weight.
 */
export type FontMetricFallbackBinding = {
  fontId: string;
  instanceId: string;
  codepoint: number;
  fallbackFontId: string;
  fallbackInstanceId: string;
  fallbackWeight: number;
  assetPath: string;
  metricsPath: string;
  assetSha256: string;
  metricsSha256: string;
};
