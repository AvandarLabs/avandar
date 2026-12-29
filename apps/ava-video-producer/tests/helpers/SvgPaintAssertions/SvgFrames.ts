import assert from "node:assert/strict";
import { setBoundedCacheEntry } from "../../../src/textMetrics/setBoundedCacheEntry/setBoundedCacheEntry";
import {
  type Attributes,
  SvgFrameAttributes,
  type TypographyFields,
} from "./SvgFrameAttributes";

export type { Attributes };

/** Accumulated SVG paint, transform, and text state for frame assertions. */
export type Frame = TypographyFields & {
  tag: string;
  fill: string;
  fillOpacity: number;
  ariaLabel?: string;
  textElementId?: number;
  textAttributes?: Attributes;
  scaleX: number;
  scaleY: number;
  translateX: number;
  translateY: number;
  opacity: number;
  isInert: boolean;
  anchor: string;
  cursor?: { x: number; y: number; hasText: boolean };
};

type CreateFrameOptions = {
  parent: Frame;
  tag: string;
  attributes: Attributes;
  hasRelevantText: boolean;
  tokenIndex?: number;
};

/** Parses a supported finite SVG numeric coordinate. */
function _getSvgNumber({
  value,
  fallback,
}: Readonly<{
  value: string | undefined;
  fallback: number;
}>): number {
  if (value === undefined) {
    return fallback;
  }
  assert.match(
    value,
    /^[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?(?:px)?$/i,
    "Unsupported SVG numeric layout.",
  );
  const number = Number(value.replace(/px$/i, ""));
  assert.ok(Number.isFinite(number), "Nonfinite SVG layout.");
  return number;
}

/** Decodes supported XML character references. */
function _makeDecodedTextFromSvgEntities(value: string): string {
  if (!value.includes("&")) {
    return value;
  }
  return value.replace(/&([^;]+);/g, (_, entity: string) => {
    const named: Record<string, string> = {
      amp: "&",
      lt: "<",
      gt: ">",
      quot: '"',
      apos: "'",
    };
    if (entity in named) {
      return named[entity];
    }
    assert.match(entity, /^#(?:x[\da-f]+|\d+)$/i, "Unsupported XML entity.");
    return String.fromCodePoint(
      parseInt(
        entity.slice(entity[1].toLowerCase() === "x" ? 2 : 1),
        entity[1].toLowerCase() === "x" ? 16 : 10,
      ),
    );
  });
}

/** Most opening tags whose attributes are kept. */
const MAX_TAGS = 16384;
/**
 * Attributes by opening tag. Most of a frame stands still, so its tags are the
 * same strings on the frames before and after it.
 */
const TAG_ATTRIBUTES = new Map<string, Attributes>();

/** Reads quoted SVG attributes and decodes their values. */
function _getSvgAttributes(token: string): Attributes {
  const known = TAG_ATTRIBUTES.get(token);
  if (known) {
    return known;
  }
  // A piece cut from a string keeps that whole string in memory. A copy lets
  // go of the frame's markup.
  const tag = Buffer.from(token, "utf16le").toString("utf16le");
  // Frozen, so a test that changes one cannot change what the next one reads.
  const attributes = Object.freeze(
    Object.fromEntries(
      Array.from(
        tag.matchAll(/([\w:-]+)=(?:"([^"]*)"|'([^']*)')/g),
        ([, name, double, single]) => {
          return [name, _makeDecodedTextFromSvgEntities(double ?? single)];
        },
      ),
    ),
  );
  setBoundedCacheEntry({
    cache: TAG_ATTRIBUTES,
    key: tag,
    value: attributes,
    maxEntries: MAX_TAGS,
  });
  return attributes;
}

/** Gets the inherited text cursor after applying an element's coordinates. */
function _getCursorFromFrame({
  tag,
  attributes,
  parent,
  frame,
}: Readonly<{
  tag: string;
  attributes: Readonly<Attributes>;
  parent: Readonly<Frame>;
  frame: Readonly<Frame>;
}>): Frame["cursor"] {
  if (tag === "text" || tag === "tspan") {
    const position =
      tag === "text" ? { x: 0, y: 0, hasText: false } : parent.cursor;
    assert.ok(position, "A tspan must belong to text.");
    if (tag === "tspan" && attributes.x === undefined) {
      assert.ok(
        frame.anchor === "start" && parent.anchor === "start",
        "Unsupported anchored continuation without an absolute x reset.",
      );
    }
    return {
      x:
        _getSvgNumber({ value: attributes.x, fallback: position.x }) +
        _getSvgNumber({ value: attributes.dx, fallback: 0 }),
      y:
        _getSvgNumber({ value: attributes.y, fallback: position.y }) +
        _getSvgNumber({ value: attributes.dy, fallback: 0 }),
      hasText: attributes.x === undefined && position.hasText,
    };
  }
  return frame.cursor;
}

function _transform({
  frame,
  value,
}: Readonly<{ frame: Frame; value: string }>): Frame {
  const operations = Array.from(
    value.matchAll(/(translate|scale)\(([^)]*)\)/g),
  );
  const remainder = value.replace(/(translate|scale)\(([^)]*)\)/g, "").trim();
  assert.equal(remainder, "", "Unsupported relevant SVG transform.");
  return operations.reduce((current, [, operation, argumentsText]) => {
    const values = argumentsText
      .trim()
      .split(/[\s,]+/)
      .map((part) => {
        return _getSvgNumber({ value: part, fallback: 0 });
      });
    assert.ok(
      values.length >= 1 && values.length <= 2,
      "Unsupported transform arguments.",
    );
    return operation === "translate"
      ? {
          ...current,
          translateX: current.translateX + current.scaleX * values[0],
          translateY: current.translateY + current.scaleY * (values[1] ?? 0),
        }
      : {
          ...current,
          scaleX: current.scaleX * values[0],
          scaleY: current.scaleY * (values[1] ?? values[0]),
        };
  }, frame);
}

function _createVisibleFrame({
  options,
  opacity,
}: Readonly<{
  options: Readonly<CreateFrameOptions>;
  opacity: number;
}>): Frame {
  const { parent, tag, attributes, tokenIndex } = options;
  const curatedStyle = SvgFrameAttributes.assertSupportedAttributes({
    tag,
    attributes,
  });
  const typography = SvgFrameAttributes.getTypographyFromSvg({
    parent,
    attributes,
    curatedStyle,
    getSvgNumber: _getSvgNumber,
  });
  return _transform({
    frame: {
      ...parent,
      ...typography,
      tag,
      isInert: false,
      opacity,
      anchor: attributes["text-anchor"] ?? parent.anchor,
      fill: attributes.fill ?? parent.fill,
      fillOpacity: _getSvgNumber({
        value: attributes["fill-opacity"],
        fallback: parent.fillOpacity,
      }),
      ariaLabel: attributes["aria-label"] ?? parent.ariaLabel,
      textElementId: tag === "text" ? (tokenIndex ?? 0) : parent.textElementId,
      textAttributes: tag === "text" ? attributes : parent.textAttributes,
    },
    value: attributes.transform ?? "",
  });
}

/**
 * Creates inherited SVG layout state and validates relevant paint attributes.
 */
function _makeFrameFromSvg(options: Readonly<CreateFrameOptions>): Frame {
  const { parent, tag, attributes, hasRelevantText } = options;
  const isInert =
    parent.isInert ||
    !hasRelevantText ||
    SvgFrameAttributes.INERT_TAGS.has(tag);
  const isHidden =
    attributes.display === "none" || attributes.visibility === "hidden";
  const opacity =
    parent.opacity *
    _getSvgNumber({ value: attributes.opacity, fallback: 1 }) *
    (isHidden ? 0 : 1);
  if (isInert || opacity === 0) {
    return { ...parent, tag, isInert, opacity };
  }
  const frame = _createVisibleFrame({ options, opacity });
  assert.ok(
    SvgFrameAttributes.SUPPORTED_ANCHORS.has(frame.anchor),
    "Unsupported SVG text anchor.",
  );
  const cursor = _getCursorFromFrame({ tag, attributes, parent, frame });
  return { ...frame, ...(tag === "text" || tag === "tspan" ? { cursor } : {}) };
}

/** Parses inherited SVG paint and layout state for visible text assertions. */
export const SvgFrames = {
  /** Parses a supported finite SVG numeric coordinate. */
  getSvgNumber: _getSvgNumber,
  /** Decodes supported XML character references. */
  makeDecodedTextFromSvgEntities: _makeDecodedTextFromSvgEntities,
  /** Reads quoted SVG attributes and decodes their values. */
  getSvgAttributes: _getSvgAttributes,
  /**
   * Creates inherited SVG layout state and validates relevant paint attributes.
   */
  makeFrameFromSvg: _makeFrameFromSvg,
};
