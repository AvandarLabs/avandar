import assert from "node:assert/strict";
import { getOrInsertCacheEntry } from "../../../../src/stock/caching/getOrInsertCacheEntry";
import { getTextStyleFromTypeStyle } from "../../../../src/textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { CuratedFontInstances } from "../../../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import {
  VIDEO_FONT_REGISTRY,
  VIDEO_FONT_IDS,
} from "../../../../src/videoTheme/videoFontRegistry/VideoFonts";
import type { TextStyle } from "../../../../src/textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../../src/videoTheme/videoTheme.types";

/** Options for resolving an optional curated TextStyle from SVG attributes. */
export type SvgTextStyleLookupOptions = {
  fontSize: number;
  fontFamily?: string;
  fontWeight?: number;
  letterSpacing?: number;
  hasExplicitLetterSpacing?: boolean;
  fontVariantNumeric?: string;
  fontFeatureSettings?: string;
  style?: Readonly<TextStyle>;
  theme?: Readonly<ResolvedVideoTheme>;
};

type CuratedStyleBuildOptions = {
  fontId: string;
  fontWeight: number;
  fontSize: number;
  letterSpacing: number;
  figures: "normal" | "tabular";
};

const DISABLED_SHAPING_STYLE_KEYS = [
  "font-kerning",
  "font-variant-ligatures",
  "font-synthesis",
  "font-optical-sizing",
] as const;

const CURATED_STYLE_KEYS = new Set([
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "font-kerning",
  "font-variant-ligatures",
  "font-synthesis",
  "font-optical-sizing",
  "font-feature-settings",
  "font-variant-numeric",
  "text-transform",
  "text-box-trim",
  "text-box-edge",
  "stroke-linejoin",
]);

const DISABLED_FEATURES = {
  kerning: false,
  ligatures: false,
  contextualAlternates: false,
  opticalSizing: false,
  synthesis: false,
} as const;

function _normalizeFamilyName(fontFamily: string): string {
  const first = fontFamily.split(",")[0]?.trim() ?? "";
  return first.replace(/^(['"])(.*)\1$/, "$2").trim();
}

function _readCuratedFontId(fontFamily: string): string | undefined {
  const normalized = _normalizeFamilyName(fontFamily);
  if (!normalized) {
    return undefined;
  }
  const instance = CuratedFontInstances.all.find((candidate) => {
    return candidate.font.provenance.familyName === normalized;
  });
  if (instance) {
    return instance.fontId;
  }
  return VIDEO_FONT_IDS.find((id) => {
    const entry = VIDEO_FONT_REGISTRY[id];
    return (
      entry.source === "curated" &&
      (id === normalized ||
        entry.face === normalized ||
        entry.label === normalized ||
        _normalizeFamilyName(entry.stack) === normalized)
    );
  });
}

/** Curated font IDs by the few family lists that graphics paint with. */
const FONT_IDS = new Map<string, { fontId: string | undefined }>();

function _findCuratedFontId(fontFamily: string): string | undefined {
  return getOrInsertCacheEntry({
    cache: FONT_IDS,
    key: fontFamily,
    create: () => {
      return { fontId: _readCuratedFontId(fontFamily) };
    },
  }).fontId;
}

function _hasValidCuratedShapingDeclarations(
  declarations: Readonly<Record<string, string>>,
): boolean {
  if (
    (declarations["font-style"] && declarations["font-style"] !== "normal") ||
    (declarations["text-transform"] &&
      declarations["text-transform"] !== "none")
  ) {
    return false;
  }
  return DISABLED_SHAPING_STYLE_KEYS.every((key) => {
    const value = declarations[key];
    return value === undefined || value.trim().toLowerCase() === "none";
  });
}

function _getCuratedPresentationStyleFromCss(
  styleValue: string,
): Record<string, string> | undefined {
  const entries = styleValue
    .split(";")
    .map((part) => {
      return part.trim();
    })
    .filter((part) => {
      return part.length > 0;
    });
  if (!entries.length) {
    return undefined;
  }
  const declarations: Record<string, string> = {};
  const allValid = entries.every((entry) => {
    const separator = entry.indexOf(":");
    if (separator <= 0) {
      return false;
    }
    const key = entry.slice(0, separator).trim().toLowerCase();
    const value = entry.slice(separator + 1).trim();
    if (!CURATED_STYLE_KEYS.has(key) || !value) {
      return false;
    }
    declarations[key] = value;
    return true;
  });
  if (!allValid || !_hasValidCuratedShapingDeclarations(declarations)) {
    return undefined;
  }
  const family = declarations["font-family"];
  return family && _findCuratedFontId(family) ? declarations : undefined;
}

function _getFontWeightFromSvgValue({
  value,
  fallback,
}: Readonly<{
  value: string | undefined;
  fallback: number | undefined;
}>): number | undefined {
  if (value === undefined) {
    return fallback;
  }
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "normal") {
    return 400;
  }
  if (trimmed === "bold") {
    return 700;
  }
  assert.match(trimmed, /^\d+(?:\.\d+)?$/, "Unsupported SVG font-weight.");
  const numeric = Number(trimmed);
  assert.ok(
    Number.isFinite(numeric) && numeric > 0,
    "Invalid SVG font-weight.",
  );
  return numeric;
}

function _getLetterSpacingFromSvgValue({
  value,
  fontSize,
  fallback,
}: Readonly<{
  value: string | undefined;
  fontSize: number;
  fallback: number;
}>): number {
  if (value === undefined) {
    return fallback;
  }
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "normal") {
    return 0;
  }
  const match = trimmed.match(/^([-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?)(px|em)?$/i);
  assert.ok(match, "Unsupported SVG letter-spacing.");
  const numeric = Number(match[1]);
  const pixels = match[2] === "em" ? numeric * fontSize : numeric;
  assert.ok(Number.isFinite(pixels), "Nonfinite SVG letter-spacing.");
  return pixels;
}

function _getFiguresFromSvg({
  fontVariantNumeric,
  fontFeatureSettings,
}: Readonly<
  Pick<SvgTextStyleLookupOptions, "fontVariantNumeric" | "fontFeatureSettings">
>): "normal" | "tabular" {
  if (fontVariantNumeric?.includes("tabular-nums")) {
    return "tabular";
  }
  if (
    fontFeatureSettings &&
    /["']tnum["']\s*(?:1|on)\b/i.test(fontFeatureSettings)
  ) {
    return "tabular";
  }
  return "normal";
}

function _makeCuratedStyle(
  options: Readonly<CuratedStyleBuildOptions>,
): TextStyle {
  const instance = CuratedFontInstances.all.find((candidate) => {
    return (
      candidate.fontId === options.fontId &&
      candidate.font.weight === options.fontWeight &&
      candidate.font.style === "normal"
    );
  });
  assert.ok(
    instance,
    `Unsupported curated font instance: ${options.fontId} weight ${options.fontWeight}.`,
  );
  return {
    profile: "generic",
    font: instance.font,
    metricsSha256: instance.metricsSha256,
    fallbacks: CuratedFontInstances.getFallbacks(instance),
    fontSize: options.fontSize,
    lineHeight: options.fontSize * 1.3,
    tracking: options.letterSpacing,
    figures: options.figures,
    textTransform: "none",
    features: DISABLED_FEATURES,
  };
}

/** Measured styles by their content, since text caches read them by object. */
const CURATED_STYLES = new Map<string, TextStyle>();

function _buildCuratedStyle(
  options: Readonly<CuratedStyleBuildOptions>,
): TextStyle {
  return getOrInsertCacheEntry({
    cache: CURATED_STYLES,
    key: JSON.stringify(options),
    create: () => {
      return Object.freeze(_makeCuratedStyle(options));
    },
  });
}

function _getCuratedTextStyleFromSvg(
  options: Readonly<SvgTextStyleLookupOptions>,
): TextStyle | undefined {
  if (options.fontFamily !== undefined) {
    const fontId = _findCuratedFontId(options.fontFamily);
    if (!fontId) {
      return undefined;
    }
    return _buildCuratedStyle({
      fontId,
      fontWeight: options.fontWeight ?? 400,
      fontSize: options.fontSize,
      letterSpacing: options.letterSpacing ?? 0,
      figures: _getFiguresFromSvg(options),
    });
  }
  if (options.style) {
    return {
      ...options.style,
      fontSize: options.fontSize,
      tracking: options.hasExplicitLetterSpacing
        ? (options.letterSpacing ?? 0)
        : options.style.tracking,
    };
  }
  if (options.theme) {
    const styleResult = getTextStyleFromTypeStyle({
      role: options.theme.semantic.text.graphic.data,
      sizePx: options.fontSize,
      defaultLineHeight: 1.3,
    });
    if (styleResult.ok && styleResult.value.profile === "generic") {
      return options.hasExplicitLetterSpacing
        ? { ...styleResult.value, tracking: options.letterSpacing ?? 0 }
        : styleResult.value;
    }
  }
  return undefined;
}

/**
 * Parses emitted SVG typography attributes and presentation styles into
 * curated `TextStyle` instances for `SvgFrames` and `SvgTextWidth`.
 */
export const SvgTextStyleHelpers = {
  /** Parses an allowlisted curated inline `style` declaration on SVG text. */
  getCuratedPresentationStyleFromCss: _getCuratedPresentationStyleFromCss,
  /** Parses an SVG `font-weight` attribute into a positive numeric weight. */
  getFontWeightFromSvgValue: _getFontWeightFromSvgValue,
  /** Parses an SVG `letter-spacing` value (`px`, `em`, unitless, `normal`). */
  getLetterSpacingFromSvgValue: _getLetterSpacingFromSvgValue,
  /** Resolves a curated `TextStyle` from SVG attributes, style, or theme. */
  getCuratedTextStyleFromSvg: _getCuratedTextStyleFromSvg,
};
