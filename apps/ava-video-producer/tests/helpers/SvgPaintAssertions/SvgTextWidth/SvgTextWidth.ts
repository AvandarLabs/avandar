import assert from "node:assert/strict";
import { getConservativeWidthFromText } from "../../../../src/stock/text/getConservativeWidthFromText";
import { getTextBoundsFromRun } from "../../../../src/textMetrics/getTextBoundsFromRun";
import { getTextRunFromText } from "../../../../src/textMetrics/getTextRunFromText";
import {
  SvgTextStyleHelpers,
  type SvgTextStyleLookupOptions,
} from "./SvgTextStyleHelpers";

/** Options for measuring SVG text advance and signed ink bounds. */
export type SvgTextMeasurementOptions = SvgTextStyleLookupOptions & {
  text: string;
  anchor?: "start" | "middle" | "end";
  baseline?: number;
};

/** Measured SVG text advance and baseline-positioned conservative bounds. */
export type SvgTextMetrics = {
  profile: "classic" | "generic";
  width: number;
  leftOffset: number;
  rightOffset: number;
  top: number;
  bottom: number;
};

type SvgAttributeMetricsOptions = {
  text: string;
  attributes: Readonly<Record<string, string>>;
  fallbackFontSize?: number;
  anchor?: "start" | "middle" | "end";
  baseline?: number;
};

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

function _getClassicWidthFromText({
  text,
  fontSize,
  letterSpacing = 0,
}: Readonly<{
  text: string;
  fontSize: number;
  letterSpacing?: number;
}>): number {
  const segments = Array.from(GRAPHEMES.segment(text));
  const baseWidth = segments.reduce((totalWidth, { segment }) => {
    const bases = Array.from(segment).filter((character) => {
      return !/[\p{Nonspacing_Mark}\p{Enclosing_Mark}\p{Default_Ignorable_Code_Point}\p{Emoji_Modifier}]/u.test(
        character,
      );
    });
    const advance = getConservativeWidthFromText({
      text: bases.join(""),
      fontSize,
    });
    const needsFallbackFloor =
      !bases.length ||
      /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3\ufe0f]/u.test(
        segment,
      );
    return (
      totalWidth +
      Math.max(advance, needsFallbackFloor ? Math.ceil(fontSize * 1.1) : 0)
    );
  }, 0);
  return segments.length > 1 && letterSpacing !== 0
    ? baseWidth + (segments.length - 1) * letterSpacing
    : baseWidth;
}

// Curated faces measure through the shared pure textMetrics module while
// Classic fallback preserves the reviewed Arial advances and grapheme floors.
// Rendered strings, coordinates, transforms and layout rejection remain
// checked independently from SVG output (separate from the Chrome oracle).
function _getMetricsFromText(
  options: Readonly<SvgTextMeasurementOptions>,
): SvgTextMetrics {
  const { text, fontSize, anchor = "start", baseline = 0 } = options;
  const curatedStyle = SvgTextStyleHelpers.getCuratedTextStyleFromSvg(options);
  if (curatedStyle) {
    const run = getTextRunFromText({ text, style: curatedStyle });
    assert.ok(
      run.ok,
      `Failed to measure curated SVG text ${JSON.stringify(text)}: ${JSON.stringify(run.ok ? [] : run.issues)}`,
    );
    const bounds = getTextBoundsFromRun({
      run: run.value,
      anchor,
      baseline,
    });
    return {
      profile: "generic",
      width: run.value.advance,
      leftOffset: bounds.xMin,
      rightOffset: bounds.xMax,
      top: bounds.yMin,
      bottom: bounds.yMax,
    };
  }
  const width = _getClassicWidthFromText({
    text,
    fontSize,
    letterSpacing: options.letterSpacing,
  });
  const anchorOffset =
    anchor === "middle" ? width / 2 : anchor === "end" ? width : 0;
  return {
    profile: "classic",
    width,
    leftOffset: -anchorOffset,
    rightOffset: width - anchorOffset,
    top: baseline - fontSize,
    bottom: baseline + fontSize * 0.3,
  };
}

function _getWidthFromText(
  options: Readonly<SvgTextMeasurementOptions>,
): number {
  return _getMetricsFromText(options).width;
}

function _getPositiveFontSize(
  rawSize: string | undefined,
  fallbackFontSize: number,
): number {
  const parsed = rawSize
    ? Number(rawSize.replace(/px$/i, ""))
    : fallbackFontSize;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackFontSize;
}

function _getMetricsFromSvgAttributes({
  text,
  attributes,
  fallbackFontSize = 16,
  anchor,
  baseline,
}: Readonly<SvgAttributeMetricsOptions>): SvgTextMetrics {
  const curated = attributes.style
    ? SvgTextStyleHelpers.getCuratedPresentationStyleFromCss(attributes.style)
    : undefined;
  const read = (key: string): string | undefined => {
    return curated?.[key] ?? attributes[key];
  };
  const fontSize = _getPositiveFontSize(read("font-size"), fallbackFontSize);
  const rawSpacing = read("letter-spacing");
  const rawAnchor = attributes["text-anchor"];
  const resolvedAnchor =
    anchor ??
    (rawAnchor === "middle" || rawAnchor === "end" ? rawAnchor : "start");
  return _getMetricsFromText({
    text,
    fontSize,
    fontFamily: read("font-family"),
    fontWeight: SvgTextStyleHelpers.getFontWeightFromSvgValue({
      value: read("font-weight"),
      fallback: undefined,
    }),
    letterSpacing: SvgTextStyleHelpers.getLetterSpacingFromSvgValue({
      value: rawSpacing,
      fontSize,
      fallback: 0,
    }),
    hasExplicitLetterSpacing: rawSpacing !== undefined,
    fontVariantNumeric: read("font-variant-numeric"),
    fontFeatureSettings: read("font-feature-settings"),
    anchor: resolvedAnchor,
    baseline,
  });
}

/** Style-aware SVG text width and bounds helpers for paint assertions. */
export const SvgTextWidth = {
  /** Returns the painted advance width for curated or Classic SVG text. */
  fromText: _getWidthFromText,
  /** Returns advance width plus baseline-positioned ink/envelope bounds. */
  getMetricsFromText: _getMetricsFromText,
  /** Measures text directly from parsed SVG element attributes. */
  getMetricsFromSvgAttributes: _getMetricsFromSvgAttributes,
};
