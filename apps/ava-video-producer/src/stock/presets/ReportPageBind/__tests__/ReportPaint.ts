import assert from "node:assert/strict";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

/** An axis-aligned box in canvas units. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** One painted rectangle or path, with the markers of the groups around it. */
export type PaintedShape = Box & {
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
  /** The front face of the tray, absent until it paints. */
  lip: PaintedShape | undefined;
};

type GroupState = {
  tag: string;
  x: number;
  y: number;
  opacity: number;
  markers: Record<string, string>;
};

type Point = { x: number; y: number };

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

/** Points along a path, which bound everything it paints. */
function _getPathPoints(d: string): Point[] {
  return Array.from(d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)).reduce<Point[]>(
    (points, [, command, body]) => {
      const values = body
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      const pen = points.at(-1) ?? { x: 0, y: 0 };
      assert.match(command, /[MLHVCZhvz]/, `Unsupported command ${command}`);
      if (command === "H" || command === "h") {
        const start = command === "h" ? pen.x : 0;
        return [...points, { x: start + values[0], y: pen.y }];
      }
      if (command === "V" || command === "v") {
        const start = command === "v" ? pen.y : 0;
        return [...points, { x: pen.x, y: start + values[0] }];
      }
      const pairs = values.flatMap((value, index) => {
        return index % 2 === 0 ? [{ x: value, y: values[index + 1] }] : [];
      });
      return [
        ...points,
        ...(command === "C"
          ? _getCurvePoints({ from: pen, controls: pairs })
          : pairs),
      ];
    },
    [],
  );
}

function _getRectPoints(attributes: Record<string, string>): Point[] {
  const x = Number(attributes.x ?? 0);
  const y = Number(attributes.y ?? 0);
  return [
    { x, y },
    {
      x: x + Number(attributes.width ?? 0),
      y: y + Number(attributes.height ?? 0),
    },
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
  const points =
    state.tag === "rect"
      ? _getRectPoints(attributes)
      : _getPathPoints(attributes.d ?? "");
  const xs = points.map((point) => {
    return point.x + state.x;
  });
  const ys = points.map((point) => {
    return point.y + state.y;
  });
  const hasStroke = ![undefined, "none"].includes(attributes.stroke);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
    markers: state.markers,
    halfStroke: hasStroke ? Number(attributes["stroke-width"] ?? 1) / 2 : 0,
    isFilled: attributes.fill !== undefined && attributes.fill !== "none",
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

/** One outline for the parts a hand-drawn box is painted from. */
function _getUnion(shapes: readonly PaintedShape[]): PaintedShape | undefined {
  return shapes.length === 0
    ? undefined
    : shapes.reduce((union, shape) => {
        return {
          ...union,
          left: Math.min(union.left, shape.left),
          top: Math.min(union.top, shape.top),
          right: Math.max(union.right, shape.right),
          bottom: Math.max(union.bottom, shape.bottom),
          isFilled: union.isFilled || shape.isFilled,
        };
      });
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

/** Reads one drawn report frame back into boxes, texts and paint order. */
export function getReportFrameFromMarkup(markup: string): ReportFrame {
  const { shapes, markersAt } = _walk(markup);
  const paperShapes = _getMarked({ shapes, marker: "data-page-paper" });
  const paperIds = [
    ...new Set(
      paperShapes.map(({ markers }) => {
        return markers["data-page-paper"];
      }),
    ),
  ];
  return {
    shapes,
    texts: getDrawnStockPaintFromMarkup(markup).texts.map((text) => {
      return { ...text, markers: markersAt.get(text.paintIndex) ?? {} };
    }),
    header: _getUnion(_getMarked({ shapes, marker: "data-header-paper" })),
    papers: paperIds.flatMap((id) => {
      const paper = _getUnion(
        paperShapes.filter(({ markers }) => {
          return markers["data-page-paper"] === id;
        }),
      );
      return paper ? [paper] : [];
    }),
    // The tray's front face is the first shape of its labelled group.
    lip: _getMarked({ shapes, marker: "data-destination" }).find(
      ({ isFilled }) => {
        return isFilled;
      },
    ),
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
