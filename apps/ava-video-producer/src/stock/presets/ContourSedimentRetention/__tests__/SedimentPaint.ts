import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

/** An axis-aligned box in canvas units. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** One point in canvas units. */
export type Point = { x: number; y: number };

/** One painted rectangle, circle or path, with the markers around it. */
export type PaintedShape = Box & {
  tag: string;
  /** The points of every pen stroke, one list for each. */
  outlines: Point[][];
  /** Diagnostic attributes of the shape and of the groups around it. */
  markers: Readonly<Record<string, string>>;
  fill: string;
  stroke: string;
  halfStroke: number;
  opacity: number;
};

/** One drawn frame of the hillside, read back from its SVG markup. */
export type SedimentFrame = { shapes: PaintedShape[]; texts: DrawnText[] };

type GroupState = {
  x: number;
  y: number;
  opacity: number;
  markers: Record<string, string>;
};

/** Straight pieces each curve of a hand-drawn line is read as. */
const NUM_CURVE_PIECES = 8;

const ROOT: GroupState = { x: 0, y: 0, opacity: 1, markers: {} };

function _getAttributes(token: string): Record<string, string> {
  return Object.fromEntries(
    Array.from(token.matchAll(/([\w:-]+)="([^"]*)"/g), ([, name, value]) => {
      return [name, value];
    }),
  );
}

function _getChildState({
  parent,
  attributes,
}: Readonly<{
  parent: GroupState;
  attributes: Record<string, string>;
}>): GroupState {
  const shift = (attributes.transform ?? "").match(
    /^translate\(([^ ,)]+)[ ,]([^)]+)\)$/,
  );
  assert.ok(
    attributes.transform === undefined || shift,
    `Unsupported transform ${attributes.transform}`,
  );
  const markers = Object.entries(attributes).filter(([name]) => {
    return name.startsWith("data-");
  });
  return {
    x: parent.x + Number(shift?.[1] ?? 0),
    y: parent.y + Number(shift?.[2] ?? 0),
    opacity: parent.opacity * Number(attributes.opacity ?? 1),
    markers: { ...parent.markers, ...Object.fromEntries(markers) },
  };
}

function _getCurvePoints({
  from,
  controls: [first, second, end],
}: Readonly<{ from: Point; controls: readonly Point[] }>): Point[] {
  return Array.from({ length: NUM_CURVE_PIECES }, (_, index) => {
    const t = (index + 1) / NUM_CURVE_PIECES;
    const rest = 1 - t;
    const mix = (axis: "x" | "y") => {
      return (
        rest ** 3 * from[axis] +
        3 * rest ** 2 * t * first[axis] +
        3 * rest * t ** 2 * second[axis] +
        t ** 3 * end[axis]
      );
    };
    return { x: mix("x"), y: mix("y") };
  });
}

/** The points one path command adds after the pen's position. */
function _getCommandPoints({
  command,
  values,
  pen,
}: Readonly<{ command: string; values: number[]; pen: Point }>): Point[] {
  const isRelative = command === command.toLowerCase();
  const origin = isRelative ? pen : { x: 0, y: 0 };
  const pairs = values.flatMap((value, index) => {
    return index % 2 === 0
      ? [{ x: origin.x + value, y: origin.y + values[index + 1] }]
      : [];
  });
  switch (command.toUpperCase()) {
    case "C":
      return _getCurvePoints({ from: pen, controls: pairs });
    case "H":
      return [{ x: origin.x + values[0], y: pen.y }];
    case "V":
      return [{ x: pen.x, y: origin.y + values[0] }];
    default:
      return pairs;
  }
}

function _getPathOutlines(d: string): Point[][] {
  return Array.from(d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)).reduce<Point[][]>(
    (outlines, [, command, body]) => {
      assert.match(command, /[MLHVCZhvlz]/, `Unsupported command ${command}`);
      const values = (body.match(/-?[\d.]+(?:e[+-]?\d+)?/gi) ?? []).map(Number);
      const outline = outlines.at(-1) ?? [];
      const pen = outline.at(-1) ?? { x: 0, y: 0 };
      if (command === "M") {
        return [...outlines, _getCommandPoints({ command, values, pen })];
      }
      const points =
        command.toUpperCase() === "Z"
          ? outline.slice(0, 1)
          : _getCommandPoints({ command, values, pen });
      return [...outlines.slice(0, -1), [...outline, ...points]];
    },
    [],
  );
}

function _getRectOutline(attributes: Record<string, string>): Point[] {
  const left = Number(attributes.x ?? 0);
  const top = Number(attributes.y ?? 0);
  const right = left + Number(attributes.width ?? 0);
  const bottom = top + Number(attributes.height ?? 0);
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
    { x: left, y: top },
  ];
}

function _getCircleOutline(attributes: Record<string, string>): Point[] {
  const radius = Number(attributes.r);
  return Array.from({ length: 33 }, (_, index) => {
    const angle = (index / 16) * Math.PI;
    return {
      x: Number(attributes.cx) + radius * Math.cos(angle),
      y: Number(attributes.cy) + radius * Math.sin(angle),
    };
  });
}

function _getOutlines({
  tag,
  attributes,
}: Readonly<{ tag: string; attributes: Record<string, string> }>): Point[][] {
  switch (tag) {
    case "rect":
      return [_getRectOutline(attributes)];
    case "circle":
      return [_getCircleOutline(attributes)];
    default:
      return _getPathOutlines(attributes.d ?? "");
  }
}

/** The smallest box around a list of points. */
export function getBoxFromPoints(points: readonly Point[]): Box {
  const xs = points.map(prop("x"));
  const ys = points.map(prop("y"));
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

function _getShape({
  state,
  tag,
  attributes,
}: Readonly<{
  state: GroupState;
  tag: string;
  attributes: Record<string, string>;
}>): PaintedShape {
  const outlines = _getOutlines({ tag, attributes }).map((outline) => {
    return outline.map(({ x, y }) => {
      return { x: x + state.x, y: y + state.y };
    });
  });
  const { stroke = "none", fill = "black" } = attributes;
  return {
    ...getBoxFromPoints(outlines.flat()),
    tag,
    outlines,
    markers: state.markers,
    fill,
    stroke,
    halfStroke:
      stroke === "none" ? 0 : Number(attributes["stroke-width"] ?? 1) / 2,
    opacity: state.opacity,
  };
}

function _getShapes(markup: string): PaintedShape[] {
  const stack = [ROOT];
  return (markup.match(/<[^>]+>/g) ?? []).flatMap((token) => {
    if (token.startsWith("</")) {
      stack.pop();
      return [];
    }
    const tag = token.match(/^<([\w:-]+)/)?.[1] ?? "";
    const attributes = _getAttributes(token);
    const state = _getChildState({
      parent: stack.at(-1) ?? ROOT,
      attributes,
    });
    if (!token.endsWith("/>")) {
      stack.push(state);
    }
    return ["rect", "path", "circle"].includes(tag) && state.opacity > 0
      ? [_getShape({ state, tag, attributes })]
      : [];
  });
}

/** Reads one drawn frame back into painted shapes and texts. */
export function getSedimentFrameFromMarkup(markup: string): SedimentFrame {
  return {
    shapes: _getShapes(markup),
    texts: getDrawnStockPaintFromMarkup(markup).texts,
  };
}

/** Every painted shape that carries a marker itself or through its group. */
export function getMarkedShapes({
  frame,
  marker,
}: Readonly<{ frame: SedimentFrame; marker: string }>): PaintedShape[] {
  return frame.shapes.filter(({ markers }) => {
    return marker in markers;
  });
}

/** A shape's box grown by half its stroke: everything it inks. */
export function getInkBox(shape: PaintedShape): Box {
  const { left, top, right, bottom, halfStroke } = shape;
  return {
    left: left - halfStroke,
    top: top - halfStroke,
    right: right + halfStroke,
    bottom: bottom + halfStroke,
  };
}

/** Whether two boxes share any area. */
export function hasOverlap(first: Box, second: Box): boolean {
  return (
    Math.max(first.left, second.left) + 1e-6 <
      Math.min(first.right, second.right) &&
    Math.max(first.top, second.top) + 1e-6 <
      Math.min(first.bottom, second.bottom)
  );
}

/** Whether one box lies inside another, edges included. */
export function isInside(inner: Box, outer: Box): boolean {
  return (
    inner.left >= outer.left - 1e-6 &&
    inner.right <= outer.right + 1e-6 &&
    inner.top >= outer.top - 1e-6 &&
    inner.bottom <= outer.bottom + 1e-6
  );
}

/**
 * The highest and lowest point a shape reaches on one vertical line, or
 * undefined where it does not reach that line at all.
 */
export function getReachAtX({
  shape,
  x,
}: Readonly<{ shape: PaintedShape; x: number }>):
  | { top: number; bottom: number }
  | undefined {
  const ys = shape.outlines.flatMap((outline) => {
    return outline.slice(1).flatMap((to, index) => {
      const from = outline[index];
      const run = to.x - from.x;
      if (x < Math.min(from.x, to.x) || x > Math.max(from.x, to.x)) {
        return [];
      }
      if (run === 0) {
        return [from.y, to.y];
      }
      const y = from.y + ((x - from.x) / run) * (to.y - from.y);
      // A slanted line of a given weight inks more on the vertical, but never
      // further past its own ends than half its weight.
      const { halfStroke } = shape;
      const reach = halfStroke * Math.hypot(1, (to.y - from.y) / run);
      return [
        Math.max(y - reach, Math.min(from.y, to.y) - halfStroke),
        Math.min(y + reach, Math.max(from.y, to.y) + halfStroke),
      ];
    });
  });
  return ys.length === 0
    ? undefined
    : { top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Points read across a box when looking for ink inside it. */
const NUM_BOX_SAMPLES = 24;

/** Whether a shape inks or fills any spot of a box, read across the box. */
export function isInkInBox({
  shape,
  box,
}: Readonly<{ shape: PaintedShape; box: Box }>): boolean {
  if (!hasOverlap(getInkBox(shape), box)) {
    return false;
  }
  return Array.from({ length: NUM_BOX_SAMPLES + 1 }, (_, index) => {
    return box.left + (index / NUM_BOX_SAMPLES) * (box.right - box.left);
  }).some((x) => {
    const reach = getReachAtX({ shape, x });
    return reach && reach.top < box.bottom && reach.bottom > box.top;
  });
}

/** Distance between two readings along a shape. */
const SAMPLE_STEP = 2;

/** Places across a shape to read it at, both ends included. */
export function getSampleXs({ left, right }: Box): number[] {
  const numSteps = Math.floor((right - left) / SAMPLE_STEP);
  return [
    ...Array.from({ length: numSteps + 1 }, (_, index) => {
      return left + index * SAMPLE_STEP;
    }),
    right,
  ];
}

/** Whether one shape comes closer than `air` to another, read along it. */
export function isTouching({
  shape,
  other,
  air = 0,
}: Readonly<{
  shape: PaintedShape;
  other: PaintedShape;
  air?: number;
}>): boolean {
  const { left, top, right, bottom } = getInkBox(shape);
  const reached = {
    left: left - air,
    top: top - air,
    right: right + air,
    bottom: bottom + air,
  };
  if (!hasOverlap(reached, getInkBox(other))) {
    return false;
  }
  return getSampleXs(shape).some((x) => {
    const own = getReachAtX({ shape, x });
    const theirs = getReachAtX({ shape: other, x });
    return (
      own &&
      theirs &&
      own.top - air < theirs.bottom &&
      theirs.top < own.bottom + air
    );
  });
}
