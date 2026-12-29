import assert from "node:assert/strict";
import { cacheByMarkup } from "../../../../../tests/helpers/cacheByMarkup/cacheByMarkup";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { getOrInsertCacheEntry } from "../../../caching/getOrInsertCacheEntry";
import { getNumbersFromAttributes, getShapeSegments } from "./getShapeSegments";
import type { PathSegment as Segment } from "./getSegmentsFromPath";

/** An axis-aligned box in canvas units. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** The ink of one straight or curved stretch, or of one whole filled shape. */
export type Ink = Box & {
  /** The product of its own and every surrounding opacity. */
  opacity: number;
  /** Stroke color for a line, fill color for an area. */
  color: string;
  /** The `data-*` names and values around it, the nearest one winning. */
  data: Record<string, string>;
};

type Attributes = Record<string, string>;
type State = {
  tag: string;
  scaleX: number;
  scaleY: number;
  x: number;
  y: number;
  paint: Attributes;
  opacity: number;
  data: Record<string, string>;
  clip: Box | undefined;
  isInert: boolean;
};

const INHERITED = ["fill", "stroke", "stroke-width", "stroke-linecap"];
const ROOT: State = {
  tag: "root",
  scaleX: 1,
  scaleY: 1,
  x: 0,
  y: 0,
  paint: { fill: "#000000", "stroke-width": "1" },
  opacity: 1,
  data: {},
  clip: undefined,
  isInert: false,
};

/** Whether two boxes share an area, however small. */
export function isOverlapping(
  first: Readonly<Box>,
  second: Readonly<Box>,
): boolean {
  return (
    Math.min(first.right, second.right) - Math.max(first.left, second.left) >
      1e-6 &&
    Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) >
      1e-6
  );
}

/** Whether a box lies in another one, up to its very edge. */
export function isInside(inner: Readonly<Box>, outer: Readonly<Box>): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

/** The part of a box that lies in another one, or undefined without any. */
export function getOverlap(
  box: Readonly<Box>,
  frame: Readonly<Box>,
): Box | undefined {
  const cut = {
    left: Math.max(box.left, frame.left),
    top: Math.max(box.top, frame.top),
    right: Math.min(box.right, frame.right),
    bottom: Math.min(box.bottom, frame.bottom),
  };
  return cut.left < cut.right && cut.top < cut.bottom ? cut : undefined;
}

/** How far two boxes stand apart. 0 when they touch or overlap. */
export function getDistance(
  first: Readonly<Box>,
  second: Readonly<Box>,
): number {
  return Math.hypot(
    Math.max(0, first.left - second.right, second.left - first.right),
    Math.max(0, first.top - second.bottom, second.top - first.bottom),
  );
}

/** The box around every one of these, or undefined around none. */
export function getUnion(boxes: ReadonlyArray<Readonly<Box>>): Box | undefined {
  return boxes.length === 0
    ? undefined
    : {
        left: Math.min(
          ...boxes.map(({ left }) => {
            return left;
          }),
        ),
        top: Math.min(
          ...boxes.map(({ top }) => {
            return top;
          }),
        ),
        right: Math.max(
          ...boxes.map(({ right }) => {
            return right;
          }),
        ),
        bottom: Math.max(
          ...boxes.map(({ bottom }) => {
            return bottom;
          }),
        ),
      };
}

const RECT_FIELDS = ["x", "y", "width", "height"];
function _getSegmentBox({
  segment: { points, isStraight },
  reach,
  isButt,
}: Readonly<{ segment: Segment; reach: number; isButt: boolean }>): Box {
  const box = getUnion(
    points.map(({ x, y }) => {
      return { left: x, right: x, top: y, bottom: y };
    }),
  )!;
  // A butt end stops at its point, so a level or upright line only has width.
  const isLevel = isStraight && isButt && box.top === box.bottom;
  const isUpright = isStraight && isButt && box.left === box.right;
  const alongX = isLevel ? 0 : reach;
  const alongY = isUpright ? 0 : reach;
  return {
    left: box.left - alongX,
    right: box.right + alongX,
    top: box.top - alongY,
    bottom: box.bottom + alongY,
  };
}

function _place({
  box,
  state: { scaleX, scaleY, x, y },
}: Readonly<{ box: Box; state: State }>): Box {
  // A mirrored shape's left edge ends up on its right.
  const sides = [x + scaleX * box.left, x + scaleX * box.right];
  return {
    left: Math.min(...sides),
    right: Math.max(...sides),
    top: y + scaleY * box.top,
    bottom: y + scaleY * box.bottom,
  };
}

function _getInk({
  state,
  attributes,
}: Readonly<{ state: State; attributes: Attributes }>): Ink[] {
  const { tag, paint, opacity, data, clip } = state;
  const segments = getShapeSegments({ tag, attributes });
  const reach = Number(paint["stroke-width"]) / 2;
  const isButt = (paint["stroke-linecap"] ?? "butt") === "butt";
  const isFilled = tag !== "line" && paint.fill !== "none";
  const area = getUnion(
    segments.map((segment) => {
      return _getSegmentBox({ segment, reach: 0, isButt: true });
    }),
  );
  const areas = isFilled && area ? [area] : [];
  const isStroked = paint.stroke !== undefined && paint.stroke !== "none";
  const lines = isStroked
    ? segments.map((segment) => {
        return _getSegmentBox({ segment, reach, isButt });
      })
    : [];
  return [
    { boxes: areas, color: paint.fill, alpha: attributes["fill-opacity"] },
    { boxes: lines, color: paint.stroke, alpha: attributes["stroke-opacity"] },
  ].flatMap(({ boxes, color, alpha = "1" }) => {
    return boxes.flatMap((box) => {
      const placed = _place({ box, state });
      const cut = clip ? getOverlap(placed, clip) : placed;
      const paintOpacity = opacity * Number(alpha);
      return cut && paintOpacity > 0
        ? [{ ...cut, opacity: paintOpacity, color, data }]
        : [];
    });
  });
}

/** Where a tag's own coordinates start, and how large they are. */
function _getOrigin({
  parent,
  transform,
}: Readonly<{ parent: State; transform: string }>): Pick<
  State,
  "scaleX" | "scaleY" | "x" | "y"
> {
  const [, dx = "0", dy = "0"] =
    transform.match(/translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)/) ?? [];
  const [, scaleX = "1", scaleY = scaleX] =
    transform.match(/scale\(([-\d.e]+)(?:[ ,]+([\d.e]+))?\)/) ?? [];
  return {
    scaleX: parent.scaleX * Number(scaleX),
    scaleY: parent.scaleY * Number(scaleY),
    x: parent.x + parent.scaleX * Number(dx),
    y: parent.y + parent.scaleY * Number(dy),
  };
}

/** The attributes a tag hands down to everything inside it. */
type OwnState = { paint: Attributes; data: Attributes };

function _readOwnState(attributes: Attributes): OwnState {
  const entries = Object.entries(attributes);
  return {
    paint: Object.fromEntries(
      entries.filter(([name]) => {
        return INHERITED.includes(name);
      }),
    ),
    data: Object.fromEntries(
      entries.filter(([name]) => {
        return name.startsWith("data-");
      }),
    ),
  };
}

/** What a tag hands down by its attributes, which equal tags share. */
const OWN_STATES = new WeakMap<Attributes, OwnState>();

function _enter({
  parent,
  tag,
  attributes,
  clip,
}: Readonly<{
  parent: State;
  tag: string;
  attributes: Attributes;
  clip: Box | undefined;
}>): State {
  const own = getOrInsertCacheEntry({
    cache: OWN_STATES,
    key: attributes,
    create: () => {
      return _readOwnState(attributes);
    },
  });
  return {
    tag,
    ..._getOrigin({ parent, transform: attributes.transform ?? "" }),
    paint: { ...parent.paint, ...own.paint },
    opacity: parent.opacity * Number(attributes.opacity ?? 1),
    data: { ...parent.data, ...own.data },
    clip,
    isInert: parent.isInert || ["clipPath", "defs"].includes(tag),
  };
}

const SHAPES = ["path", "line", "circle", "rect"];

/** One tag's state, and the ink of the tag itself. */
type Visit = { state: State; ink: readonly Ink[] };

/**
 * Visits by the state around a tag and the attributes of the tag, which equal
 * tags share. Most of a drawing stands still, so its tags stay in the same
 * place from one frame of the film to the next.
 */
const VISITS = new WeakMap<State, WeakMap<Attributes, Visit>>();

function _visit({
  parent,
  tag,
  attributes,
  clips,
}: Readonly<{
  parent: State;
  tag: string;
  attributes: Attributes;
  clips: ReadonlyMap<string, Box>;
}>): Visit {
  const clipId = attributes["clip-path"]?.match(/#([^)]*)/)?.[1];
  assert.ok(!clipId || clips.has(clipId), `No clip ${clipId}`);
  const clip = clipId ? clips.get(clipId) : parent.clip;
  const visits = getOrInsertCacheEntry({
    cache: VISITS,
    key: parent,
    create: () => {
      return new WeakMap<Attributes, Visit>();
    },
  });
  const known = visits.get(attributes);
  // Another drawing may give the same clip another box.
  if (known && known.state.clip === clip) {
    return known;
  }
  const state = _enter({ parent, tag, attributes, clip });
  const isInk = SHAPES.includes(tag) && !state.isInert;
  const visit = { state, ink: isInk ? _getInk({ state, attributes }) : [] };
  visits.set(attributes, visit);
  return visit;
}

/** The box of a clip by the attributes of its tag, which equal tags share. */
const CLIP_BOXES = new WeakMap<Attributes, Box>();

function _readClipBox(attributes: Attributes): Box {
  const [x, y, width, height] = getNumbersFromAttributes({
    attributes,
    names: RECT_FIELDS,
  });
  return { left: x, top: y, right: x + width, bottom: y + height };
}

/** Rectangular clips by their ID. */
function _getClips(markup: string): ReadonlyMap<string, Box> {
  return new Map(
    [...markup.matchAll(/<clipPath id="([^"]*)"[^>]*>(<rect[^>]*>)/g)].map(
      ([, id, rect]) => {
        const attributes = SvgFrames.getSvgAttributes(rect);
        const box = getOrInsertCacheEntry({
          cache: CLIP_BOXES,
          key: attributes,
          create: () => {
            return _readClipBox(attributes);
          },
        });
        return [id, box];
      },
    ),
  );
}

function _readPaintedInk(markup: string): Ink[] {
  const clips = _getClips(markup);
  const stack = [ROOT];
  const tags = [...markup.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>/g)];
  return tags.flatMap(([token, closing, tag, , selfClosing]) => {
    if (closing) {
      stack.pop();
      return [];
    }
    const { state, ink } = _visit({
      parent: stack.at(-1)!,
      tag,
      attributes: SvgFrames.getSvgAttributes(token),
      clips,
    });
    if (!selfClosing) {
      stack.push(state);
    }
    return ink;
  });
}

/**
 * Every visible line and area one frame paints, in canvas units, with the
 * stroke's real width. Text is left out: `getDrawnStockPaintFromMarkup` reads
 * that. Use it to check that moving things stay clear of each other. A curve
 * takes the box around its control points, which it never leaves. The result
 * is frozen and shared by everything that reads the same markup.
 */
export const getPaintedInkFromMarkup = cacheByMarkup(_readPaintedInk);
