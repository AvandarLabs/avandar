import assert from "node:assert/strict";
import { SvgTextStyleHelpers } from "./SvgTextWidth/SvgTextStyleHelpers";

/** Attribute names and string values parsed from an SVG element. */
export type Attributes = Record<string, string>;

/** Inherited typography fields parsed from SVG attributes or curated style. */
export type TypographyFields = {
  fontSize: number;
  fontFamily?: string;
  fontWeight?: number;
  letterSpacing: number;
  hasExplicitLetterSpacing?: boolean;
  fontVariantNumeric?: string;
  fontFeatureSettings?: string;
  textSlot?: string;
};

type SupportedAttributesOptions = {
  tag: string;
  attributes: Readonly<Attributes>;
};

type TypographyLookupOptions = {
  parent: Readonly<TypographyFields>;
  attributes: Readonly<Attributes>;
  curatedStyle: Readonly<Record<string, string>> | undefined;
  getSvgNumber: (
    options: Readonly<{ value: string | undefined; fallback: number }>,
  ) => number;
};

const UNSUPPORTED_TAGS = new Set(["use", "foreignObject", "textPath"]);
const INERT_TAGS = new Set(["defs", "clipPath", "mask", "symbol"]);
const SUPPORTED_ANCHORS = new Set(["start", "middle", "end"]);
const UNSUPPORTED_ATTRIBUTES = [
  "clip-path",
  "mask",
  "filter",
  "textLength",
  "lengthAdjust",
  "rotate",
  "writing-mode",
  "word-spacing",
  "dominant-baseline",
] as const;

function _assertSupportedAttributes({
  tag,
  attributes,
}: Readonly<SupportedAttributesOptions>): Record<string, string> | undefined {
  assert.ok(
    !UNSUPPORTED_TAGS.has(tag),
    "Unsupported indirect SVG text layout.",
  );
  if (tag === "svg") {
    ["viewBox", "x", "y", "width", "height"].forEach((key) => {
      return assert.equal(
        attributes[key],
        undefined,
        `Unsupported SVG viewport ${key}.`,
      );
    });
  }
  UNSUPPORTED_ATTRIBUTES.forEach((key) => {
    return assert.equal(
      attributes[key],
      undefined,
      `Unsupported relevant SVG ${key}.`,
    );
  });
  if (attributes.style === undefined) {
    return undefined;
  }
  const curatedStyle =
    tag === "text" || tag === "tspan"
      ? SvgTextStyleHelpers.getCuratedPresentationStyleFromCss(attributes.style)
      : undefined;
  assert.ok(curatedStyle, "Unsupported relevant SVG style.");
  return curatedStyle;
}

function _getTypographyFromSvg({
  parent,
  attributes,
  curatedStyle,
  getSvgNumber,
}: Readonly<TypographyLookupOptions>): TypographyFields {
  const read = (key: string): string | undefined => {
    return curatedStyle?.[key] ?? attributes[key];
  };
  const fontSize = getSvgNumber({
    value: read("font-size"),
    fallback: parent.fontSize,
  });
  const rawLetterSpacing = read("letter-spacing");
  return {
    fontSize,
    fontFamily: read("font-family") ?? parent.fontFamily,
    fontWeight: SvgTextStyleHelpers.getFontWeightFromSvgValue({
      value: read("font-weight"),
      fallback: parent.fontWeight,
    }),
    letterSpacing: SvgTextStyleHelpers.getLetterSpacingFromSvgValue({
      value: rawLetterSpacing,
      fontSize,
      fallback: parent.letterSpacing,
    }),
    hasExplicitLetterSpacing:
      rawLetterSpacing !== undefined ? true : parent.hasExplicitLetterSpacing,
    fontVariantNumeric:
      read("font-variant-numeric") ?? parent.fontVariantNumeric,
    fontFeatureSettings:
      read("font-feature-settings") ?? parent.fontFeatureSettings,
    textSlot: attributes["data-text-slot"] ?? parent.textSlot,
  };
}

/** Supported tag/attribute guards and typography inheritance for SvgFrames. */
export const SvgFrameAttributes = {
  /** Tags whose subtrees never paint directly into the main SVG canvas. */
  INERT_TAGS,
  /** Anchors supported by text measurement helpers. */
  SUPPORTED_ANCHORS,
  /** Rejects unsupported SVG tags, attributes, viewports, or inline styles. */
  assertSupportedAttributes: _assertSupportedAttributes,
  /** Inherits SVG and curated CSS typography properties on one element. */
  getTypographyFromSvg: _getTypographyFromSvg,
};
