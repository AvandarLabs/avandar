import { prop } from "@avandar/utils";
import { parseThemedMarkup } from "../../../../../tests/helpers/parseThemedMarkup/parseThemedMarkup";
import {
  SvgTextEnvelopes,
  type SvgTextElementEnvelope,
} from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { ClassicTextMetrics } from "../../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";

type Point = { x: number; y: number };
type Box = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** One painted stroke, as the points its line runs through on this frame. */
export type InkStroke = {
  /** The authored edge, such as `1-2`, or the hop index of the walk. */
  owner: string;
  points: Point[];
  halfWidth: number;
  opacity: number;
  color: string;
  fill: string;
  /** Position in document order: a later stroke paints over an earlier one. */
  order: number;
};

/** Every directed line and node label one traversal frame paints. */
export type TraversalInk = {
  shafts: InkStroke[];
  neutralHeads: InkStroke[];
  trails: InkStroke[];
  accentHeads: InkStroke[];
  labels: Array<Box & { nodeIndex: number; text: string }>;
};

const CURVE_SAMPLES = 12;

function _getCubicPoints(corners: readonly Point[]): Point[] {
  const [start, first, second, end] = corners;
  return Array.from({ length: CURVE_SAMPLES }, (_, index) => {
    const t = (index + 1) / CURVE_SAMPLES;
    const at = (axis: "x" | "y") => {
      return (
        (1 - t) ** 3 * start[axis] +
        3 * (1 - t) ** 2 * t * first[axis] +
        3 * (1 - t) * t ** 2 * second[axis] +
        t ** 3 * end[axis]
      );
    };
    return { x: at("x"), y: at("y") };
  });
}

/** The separate lines of one path, with its curves sampled as points. */
function _getContoursFromPath(d: string): Point[][] {
  const contours: Point[][] = [];
  [...d.matchAll(/([MLCZ])([^MLCZ]*)/gu)].forEach(([, command, body]) => {
    const numbers = (body.match(/-?[\d.]+(?:e-?\d+)?/gu) ?? []).map(Number);
    const points = Array.from({ length: numbers.length / 2 }, (_, index) => {
      return { x: numbers[index * 2], y: numbers[index * 2 + 1] };
    });
    const current = contours.at(-1);
    if (command === "M" || !current) {
      contours.push(points);
      return;
    }
    if (command === "Z") {
      current.push(current[0]);
      return;
    }
    current.push(
      ...(command === "C"
        ? _getCubicPoints([current[current.length - 1], ...points])
        : points),
    );
  });
  return contours;
}

function _getLength(points: readonly Point[]): number {
  return points.slice(1).reduce((total, point, index) => {
    return (
      total + Math.hypot(point.x - points[index].x, point.y - points[index].y)
    );
  }, 0);
}

/** The first part of a line, up to a length measured along it. */
function _getDrawnPoints({
  points,
  length,
}: Readonly<{ points: readonly Point[]; length: number }>): Point[] {
  const drawn: Point[] = [points[0]];
  points.slice(1).reduce((left, point, index) => {
    const from = points[index];
    const step = Math.hypot(point.x - from.x, point.y - from.y);
    if (left > 0 && step > 0) {
      const share = Math.min(1, left / step);
      drawn.push({
        x: from.x + (point.x - from.x) * share,
        y: from.y + (point.y - from.y) * share,
      });
    }
    return left - step;
  }, length);
  return drawn;
}

function _getInherited({
  element,
  name,
}: Readonly<{ element: Element; name: string }>): string | undefined {
  return element.closest(`[${name}]`)?.getAttribute(name) ?? undefined;
}

function _getOpacity(element: Element): number {
  const own = Number(element.getAttribute("opacity") ?? 1);
  return element.parentElement ? own * _getOpacity(element.parentElement) : own;
}

function _getElementContours(element: Element): Point[][] {
  const read = (name: string) => {
    return Number(element.getAttribute(name));
  };
  return element.tagName.toLowerCase() === "line"
    ? [
        [
          { x: read("x1"), y: read("y1") },
          { x: read("x2"), y: read("y2") },
        ],
      ]
    : _getContoursFromPath(element.getAttribute("d") ?? "");
}

function _getStrokes({
  scope,
  owner,
  order,
}: Readonly<{
  scope: Element;
  owner: string;
  order: ReadonlyMap<Element, number>;
}>): InkStroke[] {
  return [...scope.querySelectorAll("line, path")].flatMap((element) => {
    const contours = _getElementContours(element);
    const total = contours.reduce((sum, points) => {
      return sum + _getLength(points);
    }, 0);
    // A line that draws itself in is one dash, slid back by what is left.
    const drawn =
      1 - Math.max(0, Number(element.getAttribute("stroke-dashoffset") ?? 0));
    return contours.map((points) => {
      return {
        owner,
        points: _getDrawnPoints({ points, length: total * drawn }),
        halfWidth:
          Number(_getInherited({ element, name: "stroke-width" }) ?? 1) / 2,
        opacity: _getOpacity(element),
        color: _getInherited({ element, name: "stroke" }) ?? "none",
        fill: _getInherited({ element, name: "fill" }) ?? "none",
        order: order.get(element) ?? -1,
      };
    });
  });
}

/**
 * A text's painted box. The shared envelopes measure Classic's Courier with
 * Arial's advances, so a Courier line takes its own fixed advance instead.
 */
function _getLabelBox(
  envelope: SvgTextElementEnvelope,
): Box & { text: string } {
  const { left, right, top, bottom, text, fontSize, attributes } = envelope;
  if (!attributes["font-family"]?.includes("Courier")) {
    return { left, right, top, bottom, text };
  }
  const width = ClassicTextMetrics.width({ text, fontSize, mono: true });
  const share = { start: 0, middle: 0.5, end: 1 }[
    attributes["text-anchor"] as "start" | "middle" | "end"
  ];
  const start = Number(attributes.x) - width * share;
  return { left: start, right: start + width, top, bottom, text };
}

function _getLabels(document: Document): TraversalInk["labels"] {
  return [...document.querySelectorAll("[data-traversal-node]")].flatMap(
    (node) => {
      const nodeIndex = Number(node.getAttribute("data-traversal-node"));
      return SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(node.outerHTML)
        .map(_getLabelBox)
        .map((box) => {
          return { nodeIndex, ...box };
        });
    },
  );
}

/**
 * Reads the lines and node labels one traversal frame really paints: how far
 * each edge has drawn, how wide it is and what lies over what. The paint
 * tests measure clearance and contact on it instead of on authored props.
 */
export function readTraversalInk(markup: string): TraversalInk {
  const document = parseThemedMarkup(`<main>${markup}</main>`);
  const order = new Map(
    [...document.querySelectorAll("*")].map((element, index) => {
      return [element, index];
    }),
  );
  const read = ({
    marker,
    attribute = marker,
  }: Readonly<{ marker: string; attribute?: string }>) => {
    return [...document.querySelectorAll(`[${marker}]`)].flatMap((scope) => {
      const owner = _getInherited({ element: scope, name: attribute }) ?? "";
      return _getStrokes({ scope, owner, order });
    });
  };
  const edges = read({ marker: "data-traversal-edge" });
  const neutralHeads = read({
    marker: "data-arrowhead",
    attribute: "data-traversal-edge",
  });
  const headOrders = new Set(neutralHeads.map(prop("order")));
  return {
    neutralHeads,
    shafts: edges.filter((stroke) => {
      return !headOrders.has(stroke.order);
    }),
    trails: read({ marker: "data-route-step" }),
    accentHeads: read({ marker: "data-route-arrowhead" }),
    labels: _getLabels(document),
  };
}

function _getDistanceToBox({
  point,
  box,
}: Readonly<{ point: Point; box: Box }>): number {
  return Math.hypot(
    Math.max(box.left - point.x, 0, point.x - box.right),
    Math.max(box.top - point.y, 0, point.y - box.bottom),
  );
}

/**
 * The clear space between a painted stroke and a box, negative when the
 * stroke's ink reaches into it. Walks the line in half-unit steps.
 */
export function getInkGapToBox({
  stroke,
  box,
}: Readonly<{ stroke: InkStroke; box: Box }>): number {
  const nearest = stroke.points.flatMap((point, index) => {
    const from = stroke.points[Math.max(0, index - 1)];
    const steps = Math.ceil(
      Math.hypot(point.x - from.x, point.y - from.y) / 0.5,
    );
    return Array.from({ length: steps + 1 }, (_, step) => {
      const share = steps === 0 ? 0 : step / steps;
      return _getDistanceToBox({
        point: {
          x: from.x + (point.x - from.x) * share,
          y: from.y + (point.y - from.y) * share,
        },
        box,
      });
    });
  });
  return Math.min(...nearest) - stroke.halfWidth;
}

function _getDistanceToSegment({
  point,
  from,
  to,
}: Readonly<{ point: Point; from: Point; to: Point }>): number {
  const step = { x: to.x - from.x, y: to.y - from.y };
  const lengthSquared = step.x ** 2 + step.y ** 2;
  const along =
    lengthSquared === 0
      ? 0
      : ((point.x - from.x) * step.x + (point.y - from.y) * step.y) /
        lengthSquared;
  const share = Math.min(1, Math.max(0, along));
  return Math.hypot(
    point.x - from.x - step.x * share,
    point.y - from.y - step.y * share,
  );
}

/** The clear space between a line's painted end and another stroke's ink. */
export function getInkGapFromLineEnd({
  line,
  other,
}: Readonly<{ line: InkStroke; other: InkStroke }>): number {
  const point = line.points[line.points.length - 1];
  const distances = other.points.slice(1).map((to, index) => {
    return _getDistanceToSegment({ point, from: other.points[index], to });
  });
  return Math.min(...distances) - line.halfWidth - other.halfWidth;
}

/** The nearest and farthest a stroke's line runs from a point. */
export function getInkReachFromPoint({
  stroke,
  point,
}: Readonly<{ stroke: InkStroke; point: Point }>): {
  nearest: number;
  farthest: number;
} {
  const distances = stroke.points.map(({ x, y }) => {
    return Math.hypot(x - point.x, y - point.y);
  });
  return { nearest: Math.min(...distances), farthest: Math.max(...distances) };
}

/** How far a stroke's ink spreads to either side of the line through it. */
export function getInkSpreadFromAxis({
  stroke,
  from,
  to,
}: Readonly<{ stroke: InkStroke; from: Point; to: Point }>): number {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const offsets = stroke.points.map(({ x, y }) => {
    return (
      ((x - from.x) * (to.y - from.y) - (y - from.y) * (to.x - from.x)) / length
    );
  });
  return (Math.max(...offsets) - Math.min(...offsets)) / 2 + stroke.halfWidth;
}
