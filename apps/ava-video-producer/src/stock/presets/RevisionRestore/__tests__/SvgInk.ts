import { prop } from "@avandar/utils";
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";

/** An axis-aligned box in canvas units. */
export type Box = { left: number; top: number; right: number; bottom: number };

type Point = { x: number; y: number };

/** One straight piece of a stroke. */
type Line = readonly [Point, Point];

/** One painted shape, with the markers of the groups around it. */
export type InkShape = Box & {
  tag: string;
  /** The stroke as straight pieces, empty without one. */
  lines: Line[];
  halfStroke: number;
  stroke: string | undefined;
  opacity: number;
  markers: Readonly<Record<string, string>>;
};

/** One visible text's wording and strength, read without measuring it. */
export type InkLabel = {
  label: string;
  opacity: number;
  fill: string | undefined;
};

/** Everything one frame paints. Texts are only measured once asked for. */
export type FrameInk = {
  /** In paint order: a later shape covers an earlier one. */
  readonly shapes: InkShape[];
  readonly labels: InkLabel[];
  readonly texts: DrawnText[];
};

type GroupState = { opacity: number; markers: Record<string, string> };

/** Straight pieces each curve of a hand-drawn line is read as. */
const NUM_CURVE_PIECES = 12;
const DRAWN_TAGS = ["rect", "path", "line", "circle"];

function _getAttributes(token: string): Record<string, string> {
  return Object.fromEntries(
    Array.from(token.matchAll(/([\w:-]+)="([^"]*)"/g), ([, name, value]) => {
      return [name, value];
    }),
  );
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

/** The pen strokes of a path, each as the points it runs through. */
function _getPathStrokes(d: string): Point[][] {
  return Array.from(d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)).reduce<Point[][]>(
    (strokes, [, command, body]) => {
      const values = (body.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
      const stroke = strokes.at(-1) ?? [];
      const pen = stroke.at(-1) ?? { x: 0, y: 0 };
      const pairs = values.flatMap((value, index) => {
        return index % 2 === 0 ? [{ x: value, y: values[index + 1] }] : [];
      });
      const extend = (points: Point[]) => {
        return [...strokes.slice(0, -1), [...stroke, ...points]];
      };
      switch (command) {
        case "M":
          return [...strokes, pairs];
        case "L":
          return extend(pairs);
        case "C":
          return extend(_getCurvePoints({ from: pen, controls: pairs }));
        case "H":
          return extend([{ x: values[0], y: pen.y }]);
        case "h":
          return extend([{ x: pen.x + values[0], y: pen.y }]);
        case "V":
          return extend([{ x: pen.x, y: values[0] }]);
        case "Z":
          return extend(stroke.slice(0, 1));
        default:
          throw new Error(`Unsupported path command ${command}`);
      }
    },
    [],
  );
}

function _getStrokes({
  tag,
  attributes,
}: Readonly<{
  tag: string;
  attributes: Record<string, string>;
}>): Point[][] {
  const read = (name: string) => {
    return Number(attributes[name] ?? 0);
  };
  if (tag === "path") {
    return _getPathStrokes(attributes.d ?? "");
  }
  if (tag === "line") {
    return [
      [
        { x: read("x1"), y: read("y1") },
        { x: read("x2"), y: read("y2") },
      ],
    ];
  }
  const box =
    tag === "circle"
      ? {
          left: read("cx") - read("r"),
          top: read("cy") - read("r"),
          right: read("cx") + read("r"),
          bottom: read("cy") + read("r"),
        }
      : {
          left: read("x"),
          top: read("y"),
          right: read("x") + read("width"),
          bottom: read("y") + read("height"),
        };
  return [
    [
      { x: box.left, y: box.top },
      { x: box.right, y: box.top },
      { x: box.right, y: box.bottom },
      { x: box.left, y: box.bottom },
      { x: box.left, y: box.top },
    ],
  ];
}

function _getShape({
  tag,
  attributes,
  state,
}: Readonly<{
  tag: string;
  attributes: Record<string, string>;
  state: GroupState;
}>): InkShape {
  const strokes = _getStrokes({ tag, attributes });
  const xs = strokes.flat().map(prop("x"));
  const ys = strokes.flat().map(prop("y"));
  const hasStroke = ![undefined, "none"].includes(attributes.stroke);
  return {
    tag,
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
    lines: hasStroke
      ? strokes.flatMap((points) => {
          return points.slice(1).map((point, index): Line => {
            return [points[index], point];
          });
        })
      : [],
    halfStroke: hasStroke ? Number(attributes["stroke-width"] ?? 1) / 2 : 0,
    stroke: attributes.stroke,
    ...state,
  };
}

/** What an element's own children inherit: its strength and its markers. */
function _getState({
  parent,
  attributes,
}: Readonly<{
  parent: GroupState;
  attributes: Record<string, string>;
}>): GroupState {
  return {
    opacity: parent.opacity * Number(attributes.opacity ?? 1),
    markers: {
      ...parent.markers,
      ...Object.fromEntries(
        Object.entries(attributes).filter(([name]) => {
          return name.startsWith("data-");
        }),
      ),
    },
  };
}

/** Reads every visible shape and text of one drawn frame. */
export function getInkFromMarkup(markup: string): FrameInk {
  const shapes: InkShape[] = [];
  const labels: InkLabel[] = [];
  const stack: GroupState[] = [{ opacity: 1, markers: {} }];
  const numDefs = { open: 0 };
  (markup.match(/<[^>]+>/g) ?? []).forEach((token) => {
    if (/^<\/?defs/.test(token)) {
      numDefs.open += token.startsWith("</") ? -1 : 1;
    }
    if (token.startsWith("</")) {
      stack.pop();
      return;
    }
    const tag = token.match(/^<([\w:-]+)/)?.[1] ?? "";
    const attributes = _getAttributes(token);
    const parent = stack.at(-1)!;
    if (attributes.transform) {
      throw new Error(`Unsupported transform ${attributes.transform}`);
    }
    const state = _getState({ parent, attributes });
    if (numDefs.open === 0 && DRAWN_TAGS.includes(tag) && state.opacity > 0) {
      shapes.push(_getShape({ tag, attributes, state }));
    }
    if (tag === "text" && state.opacity > 0) {
      labels.push({
        label: attributes["aria-label"],
        opacity: state.opacity,
        fill: attributes.fill,
      });
    }
    if (!token.endsWith("/>")) {
      stack.push(state);
    }
  });
  return {
    shapes,
    labels,
    get texts() {
      return getDrawnStockPaintFromMarkup(markup).texts;
    },
  };
}

/** The visible shapes painted under one `data-` marker. */
export function getMarkedShapes({
  ink,
  marker,
}: Readonly<{ ink: FrameInk; marker: string }>): InkShape[] {
  return ink.shapes.filter(({ markers }) => {
    return `data-${marker}` in markers;
  });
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

/** Whether a straight piece passes through a box, by clipping it to the box. */
function _isLineInBox({
  line: [from, to],
  box,
}: Readonly<{ line: Line; box: Box }>): boolean {
  const [enter, leave] = [
    { start: from.x, run: to.x - from.x, low: box.left, high: box.right },
    { start: from.y, run: to.y - from.y, low: box.top, high: box.bottom },
  ].reduce(
    ([first, last], { start, run, low, high }) => {
      if (run === 0) {
        return start > low && start < high ? [first, last] : [1, 0];
      }
      const ends = [(low - start) / run, (high - start) / run];
      return [
        Math.max(first, Math.min(...ends)),
        Math.min(last, Math.max(...ends)),
      ];
    },
    [0, 1],
  );
  return enter + 1e-6 < leave;
}

/** Whether any part of a shape's stroke, at its real width, inks a box. */
export function hasStrokeInBox({
  shape,
  box,
}: Readonly<{ shape: InkShape; box: Box }>): boolean {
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
