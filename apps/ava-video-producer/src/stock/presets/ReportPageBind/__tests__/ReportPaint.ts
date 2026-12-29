import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

/** An axis-aligned box in canvas units. */
export type Box = { left: number; top: number; right: number; bottom: number };

type Point = { x: number; y: number };

/** One straight piece of an outline. */
type Line = readonly [Point, Point];

/** One painted rectangle or path, with the markers of the groups around it. */
export type PaintedShape = Box & {
  /** The stroked outline as straight pieces, empty without a stroke. */
  lines: Line[];
  markers: Readonly<Record<string, string>>;
  halfStroke: number;
  isFilled: boolean;
  opacity: number;
  order: number;
};

/** One painted text element and the markers of the groups around it. */
export type PaintedText = DrawnText & {
  markers: Readonly<Record<string, string>>;
};

/** One drawn frame of the report, read back from its SVG markup. */
export type ReportFrame = {
  shapes: PaintedShape[];
  texts: PaintedText[];
  /** The header strip's outline, absent until it paints. */
  header: PaintedShape | undefined;
  /** Every painted page paper, in source order. */
  papers: PaintedShape[];
  /** The tray's labelled face, absent until it paints. */
  front: PaintedShape | undefined;
  /** The edge that closes over the last page, absent while the tray is open. */
  lip: PaintedShape | undefined;
};

type GroupState = {
  tag: string;
  x: number;
  y: number;
  opacity: number;
  markers: Record<string, string>;
};

/** Straight pieces each curve of a hand-drawn line is read as. */
const NUM_CURVE_PIECES = 12;

const ROOT: GroupState = { tag: "root", x: 0, y: 0, opacity: 1, markers: {} };

function _getAttributes(token: string): Record<string, string> {
  return Object.fromEntries(
    Array.from(token.matchAll(/([\w:-]+)="([^"]*)"/g), ([, name, value]) => {
      return [name, value];
    }),
  );
}

function _getChildState({
  parent,
  tag,
  attributes,
}: Readonly<{
  parent: GroupState;
  tag: string;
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
    tag,
    x: parent.x + Number(shift?.[1] ?? 0),
    y: parent.y + Number(shift?.[2] ?? 0),
    opacity: parent.opacity * Number(attributes.opacity ?? 1),
    markers: { ...parent.markers, ...Object.fromEntries(markers) },
  };
}

/** Points along one cubic curve, close enough to stand for its ink. */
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

/** Outlines along a path, one per pen stroke, which bound all it paints. */
function _getPathOutlines(d: string): Point[][] {
  return Array.from(d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)).reduce<Point[][]>(
    (outlines, [, command, body]) => {
      const values = body
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      const outline = outlines.at(-1) ?? [];
      const pen = outline.at(-1) ?? { x: 0, y: 0 };
      const extend = (points: Point[]) => {
        return [...outlines.slice(0, -1), [...outline, ...points]];
      };
      assert.match(command, /[MLHVCZhvz]/, `Unsupported command ${command}`);
      const pairs = values.flatMap((value, index) => {
        return index % 2 === 0 ? [{ x: value, y: values[index + 1] }] : [];
      });
      switch (command) {
        case "M":
          return [...outlines, pairs];
        case "C":
          return extend(_getCurvePoints({ from: pen, controls: pairs }));
        case "L":
          return extend(pairs);
        case "H":
        case "h":
          return extend([
            { x: values[0] + (command === "h" ? pen.x : 0), y: pen.y },
          ]);
        case "V":
        case "v":
          return extend([
            { x: pen.x, y: values[0] + (command === "v" ? pen.y : 0) },
          ]);
        default:
          return extend(outline.slice(0, 1));
      }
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

function _getShape({
  state,
  attributes,
  order,
}: Readonly<{
  state: GroupState;
  attributes: Record<string, string>;
  order: number;
}>): PaintedShape {
  // SVG fills a shape black when nothing says otherwise.
  assert.ok(
    attributes.fill,
    `A shape under ${JSON.stringify(state.markers)} never states its fill`,
  );
  const outlines = (
    state.tag === "rect"
      ? [_getRectOutline(attributes)]
      : _getPathOutlines(attributes.d ?? "")
  ).map((outline) => {
    return outline.map(({ x, y }) => {
      return { x: x + state.x, y: y + state.y };
    });
  });
  const xs = outlines.flat().map(prop("x"));
  const ys = outlines.flat().map(prop("y"));
  const hasStroke = ![undefined, "none"].includes(attributes.stroke);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
    lines: hasStroke
      ? outlines.flatMap((outline) => {
          return outline.slice(1).map((point, index): Line => {
            return [outline[index], point];
          });
        })
      : [],
    markers: state.markers,
    halfStroke: hasStroke ? Number(attributes["stroke-width"] ?? 1) / 2 : 0,
    isFilled: attributes.fill !== "none",
    opacity: state.opacity,
    order,
  };
}

/** Walks the markup once, in paint order, with the groups around each part. */
function _walk(markup: string): {
  shapes: PaintedShape[];
  markersAt: Map<number, Record<string, string>>;
} {
  const shapes: PaintedShape[] = [];
  const markersAt = new Map<number, Record<string, string>>();
  const stack = [ROOT];
  // The paint helpers count the same tokens, so both orders compare.
  (markup.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []).forEach(
    (token, order) => {
      const parent = stack.at(-1) ?? ROOT;
      if (!token.startsWith("<")) {
        markersAt.set(order, parent.markers);
        return;
      }
      if (token.startsWith("</")) {
        stack.pop();
        return;
      }
      const tag = token.match(/^<([\w:-]+)/)?.[1] ?? "";
      const attributes = _getAttributes(token);
      const state = _getChildState({ parent, tag, attributes });
      if (["rect", "path"].includes(tag) && state.opacity > 0) {
        shapes.push(_getShape({ state, attributes, order }));
      }
      if (!token.endsWith("/>")) {
        stack.push(state);
      }
    },
  );
  return { shapes, markersAt };
}

function _getMarked({
  shapes,
  marker,
}: Readonly<{
  shapes: readonly PaintedShape[];
  marker: string;
}>): PaintedShape[] {
  return shapes.filter(({ markers }) => {
    return marker in markers;
  });
}

/** The filled sheet of each marked part, without its outline's wobble. */
function _getSheets(
  options: Readonly<{ shapes: readonly PaintedShape[]; marker: string }>,
): PaintedShape[] {
  return _getMarked(options).filter(prop("isFilled"));
}

/** Reads one drawn report frame back into boxes, texts and paint order. */
export function getReportFrameFromMarkup(markup: string): ReportFrame {
  const { shapes, markersAt } = _walk(markup);
  return {
    shapes,
    texts: getDrawnStockPaintFromMarkup(markup).texts.map((text) => {
      return { ...text, markers: markersAt.get(text.paintIndex) ?? {} };
    }),
    header: _getSheets({ shapes, marker: "data-header-paper" })[0],
    papers: _getSheets({ shapes, marker: "data-page-paper" }),
    front: _getSheets({ shapes, marker: "data-destination" })[0],
    lip: _getSheets({ shapes, marker: "data-tray-lip" })[0],
  };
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

/** Whether a straight piece passes through a box, by clipping it to the box. */
function _isLineInBox({
  line: [from, to],
  box,
}: Readonly<{ line: Line; box: Box }>): boolean {
  const run = { x: to.x - from.x, y: to.y - from.y };
  const spans = [
    { start: from.x, length: run.x, low: box.left, high: box.right },
    { start: from.y, length: run.y, low: box.top, high: box.bottom },
  ].map(({ start, length, low, high }) => {
    if (length === 0) {
      return start > low && start < high ? [0, 1] : [1, 0];
    }
    const ends = [(low - start) / length, (high - start) / length];
    return [Math.min(...ends), Math.max(...ends)];
  });
  const enter = Math.max(
    0,
    ...spans.map(([first]) => {
      return first;
    }),
  );
  const leave = Math.min(
    1,
    ...spans.map(([, last]) => {
      return last;
    }),
  );
  return enter + 1e-6 < leave;
}

/** Whether any part of a shape's stroked outline inks a box. */
export function hasLineInBox({
  shape,
  box,
}: Readonly<{ shape: PaintedShape; box: Box }>): boolean {
  const { halfStroke, lines } = shape;
  const reach = {
    left: box.left - halfStroke,
    top: box.top - halfStroke,
    right: box.right + halfStroke,
    bottom: box.bottom + halfStroke,
  };
  return lines.some((line) => {
    return _isLineInBox({ line, box: reach });
  });
}
