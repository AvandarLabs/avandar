import assert from "node:assert/strict";
import { prop, propEq } from "@avandar/utils";
import {
  SvgPaintAssertions,
  type SvgPaintEnvelope,
} from "../../../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";

/** An axis-aligned painted rectangle in canvas units. */
export type PaintBox = Pick<
  SvgPaintEnvelope,
  "left" | "top" | "right" | "bottom"
>;

/** One painted dose unit and the authored identity its element carries. */
export type PaintedUnit = PaintBox & {
  id: string;
  outcome: string;
  recipientId: string | undefined;
  fill: string;
  opacity: number;
};

/** One straight painted stroke of a container, a lid or a leader. */
export type PaintedStroke = {
  from: Point;
  to: Point;
  halfWidth: number;
  color: string;
};

type SessionPaintFrame = {
  units: PaintedUnit[];
  strokes: PaintedStroke[];
  people: PaintBox[];
  labels: SvgPaintEnvelope[];
  /** Filled containers, with the labels painted before each of them. */
  fills: Array<PaintBox & { labelsBeneath: number }>;
};

type Point = { x: number; y: number };

/** A stroke farther than this from a box needs no exact distance. */
const FAR = 20;
/** Straight pieces each curve of a hand-drawn line is read as. */
const NUM_CURVE_PIECES = 12;
const PERSON_GROUP =
  /<g transform="translate\((\S+) (\S+)\) scale\((\S+)\)"([^>]*)>.*?<\/g>/g;

function _getAttribute({
  element,
  name,
}: Readonly<{ element: string; name: string }>): string | undefined {
  return element.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
}

function _getHalfStroke(element: string): number {
  const stroke = _getAttribute({ element, name: "stroke" });
  return stroke === undefined || stroke === "none"
    ? 0
    : Number(_getAttribute({ element, name: "stroke-width" }) ?? 1) / 2;
}

function _getStrokeColor(element: string): string {
  return _getAttribute({ element, name: "stroke" }) ?? "none";
}

function _getUnits(rects: readonly SvgPaintEnvelope[]): PaintedUnit[] {
  return rects
    .filter(({ attributes }) => {
      return "data-dose" in attributes;
    })
    .map(({ attributes, left, top, right, bottom, fill, opacity }) => {
      const inset =
        attributes.stroke === undefined || attributes.stroke === "none"
          ? 0
          : Number(attributes["stroke-width"] ?? 1) / 2;
      return {
        id: attributes["data-dose"],
        outcome: attributes["data-outcome"],
        recipientId: attributes["data-recipient-id"],
        fill,
        opacity,
        left: left - inset,
        top: top - inset,
        right: right + inset,
        bottom: bottom + inset,
      };
    });
}

/** Points along one cubic curve, close enough to stand for its ink. */
function _getCurvePoints({
  from,
  values,
}: Readonly<{ from: Point; values: readonly number[] }>): Point[] {
  const [x1, y1, x2, y2, x, y] = values;
  const getCoordinate = ({
    t,
    controls: [start, first, second, end],
  }: Readonly<{ t: number; controls: readonly number[] }>) => {
    const rest = 1 - t;
    return (
      rest ** 3 * start +
      3 * rest ** 2 * t * first +
      3 * rest * t ** 2 * second +
      t ** 3 * end
    );
  };
  return Array.from({ length: NUM_CURVE_PIECES }, (_, index) => {
    const t = (index + 1) / NUM_CURVE_PIECES;
    return {
      x: getCoordinate({ t, controls: [from.x, x1, x2, x] }),
      y: getCoordinate({ t, controls: [from.y, y1, y2, y] }),
    };
  });
}

/**
 * Straight pieces of a path. A corner contributes its control polygon and a
 * hand-drawn line the points along it.
 */
function _getPathLines(d: string): Array<{ from: Point; to: Point }> {
  const lines: Array<{ from: Point; to: Point }> = [];
  let pen: Point = { x: 0, y: 0 };
  const drawTo = (to: Point) => {
    lines.push({ from: pen, to });
    pen = to;
  };
  Array.from(d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)).forEach(
    ([, command, body]) => {
      const values = body
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      assert.match(command, /[MLHVQC]/, `Unsupported path command ${command}`);
      if (command === "H") {
        drawTo({ x: values[0], y: pen.y });
        return;
      }
      if (command === "V") {
        drawTo({ x: pen.x, y: values[0] });
        return;
      }
      if (command === "C") {
        assert.equal(values.length, 6, "One curve per command");
        _getCurvePoints({ from: pen, values }).forEach(drawTo);
        return;
      }
      values.forEach((x, index) => {
        if (index % 2 !== 0) {
          return;
        }
        const point = { x, y: values[index + 1] };
        if (command === "M" && index === 0) {
          pen = point;
        } else {
          drawTo(point);
        }
      });
    },
  );
  return lines;
}

function _getStrokes(markup: string): PaintedStroke[] {
  const paths = Array.from(markup.matchAll(/<path [^>]*>/g)).flatMap(
    ([element]) => {
      const halfWidth = _getHalfStroke(element);
      return halfWidth === 0
        ? []
        : _getPathLines(_getAttribute({ element, name: "d" }) ?? "").map(
            (line) => {
              return { ...line, halfWidth, color: _getStrokeColor(element) };
            },
          );
    },
  );
  const outlines = Array.from(markup.matchAll(/<rect [^>]*>/g)).flatMap(
    ([element]) => {
      const halfWidth = _getHalfStroke(element);
      if (halfWidth === 0 || element.includes("data-dose=")) {
        return [];
      }
      const [x, y, width, height] = ["x", "y", "width", "height"].map(
        (name) => {
          return Number(_getAttribute({ element, name }));
        },
      );
      return _getPathLines(
        `M${x} ${y} H${x + width} V${y + height} H${x} V${y}`,
      ).map((line) => {
        return { ...line, halfWidth, color: _getStrokeColor(element) };
      });
    },
  );
  return [...paths, ...outlines];
}

function _getPeople(markup: string): PaintBox[] {
  return Array.from(markup.matchAll(PERSON_GROUP)).map(
    ([, x, y, scale, attributes]) => {
      const halfStroke = _getHalfStroke(attributes);
      const factor = Number(scale);
      return {
        left: Number(x) - factor * (11 + halfStroke),
        right: Number(x) + factor * (11 + halfStroke),
        top: Number(y) - factor * (21 + halfStroke),
        bottom: Number(y) + factor * (25 + halfStroke),
      };
    },
  );
}

function _getFills(markup: string): SessionPaintFrame["fills"] {
  return Array.from(markup.matchAll(/<path [^>]*>/g)).flatMap(
    ({ 0: element, index }) => {
      const fill = _getAttribute({ element, name: "fill" }) ?? "none";
      const lines = _getPathLines(_getAttribute({ element, name: "d" }) ?? "");
      const points = lines.flatMap(({ from, to }) => {
        return [from, to];
      });
      return fill === "none"
        ? []
        : [
            {
              left: Math.min(...points.map(prop("x"))),
              right: Math.max(...points.map(prop("x"))),
              top: Math.min(...points.map(prop("y"))),
              bottom: Math.max(...points.map(prop("y"))),
              labelsBeneath: (
                markup.slice(0, index).match(/<text [^>]*aria-label=/g) ?? []
              ).length,
            },
          ];
    },
  );
}

function _fromMarkup(markup: string): SessionPaintFrame {
  const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(markup);
  const furniture = markup.replaceAll(PERSON_GROUP, "");
  return {
    units: _getUnits(paint.filter(propEq("kind", "rect"))),
    strokes: _getStrokes(furniture),
    fills: _getFills(furniture),
    people: _getPeople(markup),
    labels: paint.filter(propEq("kind", "text")),
  };
}

function _isPointInBox({
  point,
  box,
}: Readonly<{ point: Point; box: PaintBox }>): boolean {
  return _getPointToBox({ point, box }) === 0;
}

/** Free space between two boxes along the axis that separates them most. */
function _getBoxGap(first: PaintBox, second: PaintBox): number {
  return Math.max(
    first.left - second.right,
    second.left - first.right,
    first.top - second.bottom,
    second.top - first.bottom,
  );
}

function _getPointToBox({
  point,
  box,
}: Readonly<{ point: Point; box: PaintBox }>): number {
  return Math.hypot(
    Math.max(box.left - point.x, 0, point.x - box.right),
    Math.max(box.top - point.y, 0, point.y - box.bottom),
  );
}

function _getPointToSegment({
  point,
  segment: { from, to },
}: Readonly<{
  point: Point;
  segment: Pick<PaintedStroke, "from" | "to">;
}>): number {
  const run = { x: to.x - from.x, y: to.y - from.y };
  const lengthSquared = run.x ** 2 + run.y ** 2;
  const along =
    lengthSquared === 0
      ? 0
      : ((point.x - from.x) * run.x + (point.y - from.y) * run.y) /
        lengthSquared;
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(point.x - from.x - run.x * t, point.y - from.y - run.y * t);
}

/**
 * Free space between a box and the painted edge of a straight stroke. A
 * stroke beyond `FAR` counts its extent instead, which is never farther.
 */
function _getStrokeGap({
  box,
  stroke,
}: Readonly<{ box: PaintBox; stroke: PaintedStroke }>): number {
  const { from, to, halfWidth } = stroke;
  const extent = {
    left: Math.min(from.x, to.x),
    right: Math.max(from.x, to.x),
    top: Math.min(from.y, to.y),
    bottom: Math.max(from.y, to.y),
  };
  const extentGap = _getBoxGap(box, extent);
  if (extentGap > FAR) {
    return extentGap - halfWidth;
  }
  const corners = [box.left, box.right].flatMap((x) => {
    return [box.top, box.bottom].map((y) => {
      return { x, y };
    });
  });
  // A stroke meets the box when their extents overlap and the stroke's line
  // has box corners on both of its sides.
  const sides = corners.map(({ x, y }) => {
    return (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x);
  });
  if (extentGap <= 0 && Math.min(...sides) <= 0 && Math.max(...sides) >= 0) {
    return -halfWidth;
  }
  return (
    Math.min(
      _getPointToBox({ point: from, box }),
      _getPointToBox({ point: to, box }),
      ...corners.map((point) => {
        return _getPointToSegment({ point, segment: stroke });
      }),
    ) - halfWidth
  );
}

/** Reads the painted session geometry back out of one rendered frame. */
export const SessionPaint = {
  /** Units, strokes, people and visible labels of one rendered frame. */
  fromMarkup: _fromMarkup,
  /** Whether a point of a line lies inside a box or on its edge. */
  isPointInBox: _isPointInBox,
  /** Free space between two painted boxes. Negative when they overlap. */
  getBoxGap: _getBoxGap,
  /** Free space between a painted box and a stroke's painted edge. */
  getStrokeGap: _getStrokeGap,
};
