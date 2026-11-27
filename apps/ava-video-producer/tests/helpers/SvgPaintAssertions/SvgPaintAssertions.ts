import assert from "node:assert/strict";
import { getTextRelevantTokenIndicesFromTokens } from "./getTextRelevantTokenIndicesFromTokens";
import { type Attributes, type Frame, SvgFrames } from "./SvgFrames";
import { SvgTextWidth } from "./SvgTextWidth/SvgTextWidth";
import type { TextStyle } from "../../../src/textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../src/videoTheme/videoTheme.types";

/** Conservative painted text/rectangle bounds with explicit SVG paint facts. */
export type SvgPaintEnvelope = {
  kind: "text" | "rect";
  text?: string;
  ariaLabel?: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  opacity: number;
  fill: string;
  fillOpacity: number;
  paintIndex: number;
  attributes: Record<string, string>;
};

/** Optional external style or theme fallback when markup omits font-family. */
export type SvgPaintStyleOptions = {
  style?: Readonly<TextStyle>;
  theme?: Readonly<ResolvedVideoTheme>;
};

/** Accumulated frame state and the current text paint token. */
type TextPaintInput = SvgPaintStyleOptions & {
  frame: Frame;
  token: string;
  paintIndex: number;
};

/** Visible text paint geometry, absent for inert or empty text. */
type TextPaintResult = SvgPaintEnvelope | undefined;

function _measureFrameText({
  frame,
  text,
  style,
  theme,
}: Readonly<SvgPaintStyleOptions & { frame: Frame; text: string }>) {
  assert.ok(frame.cursor);
  const anchor =
    frame.anchor === "middle" || frame.anchor === "end"
      ? frame.anchor
      : "start";
  return SvgTextWidth.getMetricsFromText({
    text,
    fontSize: frame.fontSize,
    fontFamily: frame.fontFamily,
    fontWeight: frame.fontWeight,
    letterSpacing: frame.letterSpacing,
    hasExplicitLetterSpacing: frame.hasExplicitLetterSpacing,
    fontVariantNumeric: frame.fontVariantNumeric,
    fontFeatureSettings: frame.fontFeatureSettings,
    anchor,
    baseline: frame.cursor.y,
    style,
    theme,
  });
}

function _getTextEnvelope(options: Readonly<TextPaintInput>): TextPaintResult {
  const { frame, token, paintIndex, style, theme } = options;
  if (
    frame.isInert ||
    frame.opacity === 0 ||
    !frame.cursor ||
    (frame.tag !== "text" && frame.tag !== "tspan")
  ) {
    return undefined;
  }
  const text = SvgFrames.makeDecodedTextFromSvgEntities(token);
  if (!text) {
    return undefined;
  }
  assert.ok(
    frame.anchor === "start" || !frame.cursor.hasText,
    "Unsupported anchored continuation without an absolute x reset.",
  );
  const metrics = _measureFrameText({ frame, text, style, theme });
  const firstX =
    frame.translateX + frame.scaleX * (frame.cursor.x + metrics.leftOffset);
  const lastX =
    frame.translateX + frame.scaleX * (frame.cursor.x + metrics.rightOffset);
  const firstY = frame.translateY + frame.scaleY * metrics.top;
  const lastY = frame.translateY + frame.scaleY * metrics.bottom;
  frame.cursor.x += metrics.width;
  frame.cursor.hasText = true;
  return {
    kind: "text",
    text,
    ariaLabel: frame.ariaLabel,
    left: Math.min(firstX, lastX),
    right: Math.max(firstX, lastX),
    top: Math.min(firstY, lastY),
    bottom: Math.max(firstY, lastY),
    opacity: frame.opacity,
    fill: frame.fill,
    fillOpacity: frame.fillOpacity,
    paintIndex,
    attributes: {},
  };
}

function _getRectangleEnvelope({
  frame,
  attributes,
  paintIndex,
}: Readonly<{
  frame: Frame;
  attributes: Attributes;
  paintIndex: number;
}>): SvgPaintEnvelope {
  const x = SvgFrames.getSvgNumber({ value: attributes.x, fallback: 0 }),
    y = SvgFrames.getSvgNumber({ value: attributes.y, fallback: 0 }),
    width = SvgFrames.getSvgNumber({ value: attributes.width, fallback: 0 }),
    height = SvgFrames.getSvgNumber({ value: attributes.height, fallback: 0 });
  assert.ok(
    width >= 0 && height >= 0,
    "Unsupported negative rectangle extent.",
  );
  const firstX = frame.translateX + frame.scaleX * x,
    lastX = firstX + frame.scaleX * width;
  const firstY = frame.translateY + frame.scaleY * y,
    lastY = firstY + frame.scaleY * height;
  return {
    kind: "rect",
    left: Math.min(firstX, lastX),
    right: Math.max(firstX, lastX),
    top: Math.min(firstY, lastY),
    bottom: Math.max(firstY, lastY),
    opacity: frame.opacity,
    fill: frame.fill,
    fillOpacity: frame.fillOpacity,
    paintIndex,
    attributes,
  };
}

/** Inputs for assertText. */
type AssertTextOptions = SvgPaintStyleOptions & {
  frame: Frame;
  token: string;
  canvas?: { width: number; height: number };
  paint?: SvgPaintEnvelope[];
  paintIndex: number;
};

function _assertText({
  frame,
  token,
  canvas,
  paint,
  paintIndex,
  style,
  theme,
}: Readonly<AssertTextOptions>): void {
  const envelope = _getTextEnvelope({ frame, token, paintIndex, style, theme });
  if (!envelope) {
    return;
  }
  if (canvas) {
    assert.ok(
      envelope.left >= 0 &&
        envelope.right <= canvas.width &&
        envelope.top >= 0 &&
        envelope.bottom <= canvas.height,
      `Text outside canvas: ${JSON.stringify(envelope.text)} at [${envelope.left}, ${envelope.top}, ${envelope.right}, ${envelope.bottom}].`,
    );
  }
  if (envelope.fill !== "none" && envelope.fillOpacity > 0) {
    paint?.push(envelope);
  }
}

/** Inputs for visitToken. */
type VisitTokenOptions = SvgPaintStyleOptions & {
  stack: Frame[];
  token: string;
  canvas: { width: number; height: number } | undefined;
  hasRelevantText: boolean;
  paint?: SvgPaintEnvelope[];
  paintIndex?: number;
};

function _visitClosingTag(stack: Frame[], tag: string): void {
  const finished = stack.pop();
  assert.equal(finished?.tag, tag, "Unbalanced SVG markup.");
  const restoredParent = stack.at(-1);
  if (finished?.tag === "tspan" && restoredParent?.cursor && finished.cursor) {
    restoredParent.cursor = finished.cursor;
  }
}

function _visitOpeningTag(
  options: Readonly<VisitTokenOptions>,
  parent: Frame,
): void {
  const { stack, token, hasRelevantText, paint, paintIndex = 0 } = options;
  const opening = token.match(/^<([\w:-]+)\b/);
  assert.ok(opening, "Unsupported SVG markup token.");
  const attributes = SvgFrames.getSvgAttributes(token);
  const frame = SvgFrames.makeFrameFromSvg({
    parent,
    tag: opening[1],
    attributes,
    hasRelevantText,
  });
  if (frame.tag === "rect" && !frame.isInert && frame.opacity > 0) {
    paint?.push(_getRectangleEnvelope({ frame, attributes, paintIndex }));
  }
  if (!token.endsWith("/>")) {
    stack.push(frame);
  }
}

function _visitToken(options: VisitTokenOptions): void {
  const { stack, token, canvas, paint, paintIndex = 0, style, theme } = options;
  const parent = stack.at(-1);
  assert.ok(parent, "Unbalanced SVG markup.");
  if (token.startsWith("<!--")) {
    return;
  }
  if (!token.startsWith("<")) {
    _assertText({
      frame: parent,
      token,
      canvas,
      paint,
      paintIndex,
      style,
      theme,
    });
    return;
  }
  const closing = token.match(/^<\/([\w:-]+)>$/);
  if (closing) {
    _visitClosingTag(stack, closing[1]);
    return;
  }
  _visitOpeningTag(options, parent);
}

function _createRootFrame(): Frame {
  return {
    tag: "root",
    scaleX: 1,
    scaleY: 1,
    translateX: 0,
    translateY: 0,
    opacity: 1,
    isInert: false,
    fontSize: 16,
    letterSpacing: 0,
    anchor: "start",
    fill: "#000000",
    fillOpacity: 1,
  };
}

/**
 * Estimate visible SVG text bounds from attributes in a 960 by 600 canvas.
 * Supports inherited translate/scale, opacity, anchors, typography attributes,
 * curated presentation styles, and scalar text/tspan coordinates.
 */
function _assertSvgTextCanvasBounds({
  markup,
  width = 960,
  height = 600,
  style,
  theme,
}: Readonly<
  SvgPaintStyleOptions & { markup: string; width?: number; height?: number }
>): void {
  assert.ok(width > 0 && height > 0 && Number.isFinite(width + height));
  const stack: Frame[] = [_createRootFrame()];
  const tokens = markup.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? [];
  const relevant = getTextRelevantTokenIndicesFromTokens({ tokens });
  tokens.forEach((token, index) => {
    return _visitToken({
      stack,
      token,
      canvas: { width, height },
      hasRelevantText: relevant.has(index),
      style,
      theme,
    });
  });
  assert.equal(stack.length, 1, "Unbalanced SVG markup.");
}

/**
 * Extracts conservative actual text lines and rectangle interiors in paint
 * order, resolving curated typography attributes or supplied style fallbacks.
 */
function _getSvgVisiblePaintEnvelopesFromMarkup(
  markup: string,
  options?: Readonly<SvgPaintStyleOptions>,
): SvgPaintEnvelope[] {
  const stack: Frame[] = [_createRootFrame()],
    paint: SvgPaintEnvelope[] = [];
  const tokens = markup.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? [];
  const relevant = getTextRelevantTokenIndicesFromTokens({
    tokens,
    extraTags: ["rect"],
  });
  tokens.forEach((token, index) => {
    return _visitToken({
      stack,
      token,
      canvas: undefined,
      hasRelevantText: relevant.has(index),
      paint,
      paintIndex: index,
      style: options?.style,
      theme: options?.theme,
    });
  });
  assert.equal(stack.length, 1, "Unbalanced SVG markup.");
  return paint;
}

function _paintOverlaps({
  first,
  second,
}: {
  first: Readonly<SvgPaintEnvelope>;
  second: Readonly<SvgPaintEnvelope>;
}): boolean {
  return (
    Math.max(first.left, second.left) + 1e-6 <
      Math.min(first.right, second.right) &&
    Math.max(first.top, second.top) + 1e-6 <
      Math.min(first.bottom, second.bottom)
  );
}

/**
 * Checks caller-selected text against other text and later rectangle interiors.
 * Conservative envelopes support focused regressions, not general occlusion QA.
 */
function _assertSvgPaintClearance({
  texts,
  rectangles,
}: Readonly<{
  texts: readonly SvgPaintEnvelope[];
  rectangles: readonly SvgPaintEnvelope[];
}>): void {
  assert.ok(texts.length > 0, "Expected visible text paint.");
  texts.forEach((text, index) => {
    texts.slice(index + 1).forEach((other) => {
      return assert.equal(
        _paintOverlaps({ first: text, second: other }),
        false,
        `Text overprint: ${text.text} / ${other.text} at ${JSON.stringify([text, other])}`,
      );
    });
    rectangles
      .filter((rectangle) => {
        return rectangle.paintIndex > text.paintIndex;
      })
      .forEach((rectangle) => {
        return assert.equal(
          _paintOverlaps({ first: text, second: rectangle }),
          false,
          `Foreground covers ${text.text}: ${JSON.stringify([text, rectangle])}`,
        );
      });
  });
}

type GetVisiblePaintEnvelopesFromMarkup =
  typeof _getSvgVisiblePaintEnvelopesFromMarkup;

/** Style-aware SVG text and rectangle paint assertions for stock tests. */
export const SvgPaintAssertions = {
  /**
   * Estimate visible SVG text bounds from attributes in a 960 by 600 canvas.
   * Resolves curated faces via `src/textMetrics` and keeps Classic fallback.
   */
  assertTextCanvasBounds: _assertSvgTextCanvasBounds,
  /**
   * Extracts conservative actual text lines and rectangle interiors in paint
   * order, resolving curated typography attributes or supplied style fallbacks.
   */
  getVisiblePaintEnvelopesFromMarkup: _getSvgVisiblePaintEnvelopesFromMarkup,
  /**
   * Checks caller-selected text against other text and later rectangle
   * interiors. Conservative envelopes support focused regressions.
   */
  assertPaintClearance: _assertSvgPaintClearance,
} satisfies {
  assertTextCanvasBounds: typeof _assertSvgTextCanvasBounds;
  getVisiblePaintEnvelopesFromMarkup: GetVisiblePaintEnvelopesFromMarkup;
  assertPaintClearance: typeof _assertSvgPaintClearance;
};
