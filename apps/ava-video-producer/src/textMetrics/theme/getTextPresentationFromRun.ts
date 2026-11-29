import { CuratedFontInstances } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import type { TextRun, TextStyle } from "../textMetrics.types";
import type { ThemeTextStyle } from "./theme.types";

/** Shared CSS-compatible font attributes for HTML and SVG consumers. */
export type TextPresentationAttributes = {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: "normal";
  lineHeight: string;
  letterSpacing: number;
  fontKerning: "none";
  fontVariantLigatures: "none";
  fontSynthesis: "none";
  fontOpticalSizing: "none";
  fontFeatureSettings: string;
  fontVariantNumeric: "normal" | "tabular-nums";
  textTransform: "none";
  textBoxTrim: "trim-end";
  textBoxEdge: "text alphabetic";
  strokeLinejoin: "round";
};

/** A positioned glyph span shared by HTML spans and SVG tspans. */
export type TextPresentationSpan = {
  text: string;
  start: number;
  end: number;
  x: number;
  y: number;
  fontFamily: string;
  fontWeight: number;
  letterSpacing: 0;
};

/** Classic adds no markup. Generic spans paint exact measured sources. */
export type TextPresentation =
  | { profile: "classic"; attributes: Record<string, never> }
  | {
      profile: "generic";
      attributes: TextPresentationAttributes;
      spans: TextPresentationSpan[];
    };

function _getAttributes(
  style: Readonly<TextStyle>,
): TextPresentationAttributes {
  return {
    fontFamily: CuratedFontInstances.getFontFamilyFromTextSource({
      fontId: style.font.fontId,
      instanceId: style.font.instanceId,
      weight: style.font.weight,
      assetSha256: style.font.assetSha256,
      metricsSha256: style.metricsSha256,
      algorithmVersion: style.font.algorithmVersion,
    }),
    fontSize: style.fontSize,
    fontWeight: style.font.weight,
    fontStyle: "normal",
    lineHeight: `${style.lineHeight}px`,
    letterSpacing: style.tracking,
    fontKerning: "none",
    fontVariantLigatures: "none",
    fontSynthesis: "none",
    fontOpticalSizing: "none",
    fontFeatureSettings: '"kern" 0, "liga" 0, "clig" 0, "dlig" 0, "calt" 0',
    fontVariantNumeric: style.figures === "tabular" ? "tabular-nums" : "normal",
    textTransform: "none",
    textBoxTrim: "trim-end",
    textBoxEdge: "text alphabetic",
    strokeLinejoin: "round",
  };
}

function _hasMatchingStyle({
  style,
  run,
}: Readonly<{ style: Readonly<TextStyle>; run: Readonly<TextRun> }>): boolean {
  return (
    run.textTransform === (style.textTransform ?? "none") &&
    run.fontSize === style.fontSize &&
    run.lineHeight === style.lineHeight &&
    run.tracking === style.tracking &&
    run.figures === (style.figures ?? "normal") &&
    run.source.fontId === style.font.fontId &&
    run.source.instanceId === style.font.instanceId &&
    run.source.weight === style.font.weight &&
    run.source.algorithmVersion === style.font.algorithmVersion &&
    run.source.assetSha256 === style.font.assetSha256 &&
    run.source.metricsSha256 === style.metricsSha256
  );
}

/**
 * Supplies identical shaping settings and positioned source spans for HTML
 * and SVG. Generic consumers paint these spans at the run's baseline.
 * HTML spans use bottom positioning at that baseline, with alphabetic
 * end trimming. Positioned spans suppress inherited letter spacing because
 * their x positions already include tracking. SVG consumers translate the
 * complete span group for anchors instead of anchoring individual tspans.
 * Generic round stroke joins keep every corner inside the half-stroke ink
 * envelope used by slot bounds. Callers cannot substitute unmeasured joins.
 * Classic consumers keep their existing attributes and markup unchanged.
 */
export function getTextPresentationFromRun({
  style,
  run,
}: Readonly<{
  style: Readonly<ThemeTextStyle>;
  run?: Readonly<TextRun>;
}>): TextPresentation {
  if (style.profile === "classic") {
    return { profile: "classic", attributes: {} };
  }
  if (run && !_hasMatchingStyle({ style, run })) {
    throw new Error("Measured run does not match its presentation style");
  }
  return {
    profile: "generic",
    attributes: _getAttributes(style),
    spans: (run?.graphemes ?? []).map((grapheme) => {
      return {
        text: grapheme.text,
        start: grapheme.start,
        end: grapheme.end,
        x: grapheme.x,
        y: 0,
        fontFamily: CuratedFontInstances.getFontFamilyFromTextSource(
          grapheme.source,
        ),
        fontWeight: grapheme.source.weight,
        letterSpacing: 0,
      };
    }),
  };
}
