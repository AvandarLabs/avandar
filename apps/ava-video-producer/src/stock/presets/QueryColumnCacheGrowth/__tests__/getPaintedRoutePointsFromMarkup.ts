import assert from "node:assert/strict";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import {
  getGroupFromMarkup,
  getNumberFromMarkup,
  type InkBox,
} from "./cacheStage";

type Point = { x: number; y: number };

/** The boxes a route's own clip lets paint through, when it has one. */
function _getRouteClipBoxes(route: string): InkBox[] | undefined {
  const [, id] = route.match(/ clip-path="url\(#([^)]*)\)"/) ?? [];
  const [clip] =
    route.match(new RegExp(`<clipPath id="${id}">.*?</clipPath>`)) ?? [];
  assert.ok(!id || clip, `the clip ${id} is not drawn`);
  return clip
    ? [...clip.matchAll(/<rect[^>]*>/g)].map(([rect]) => {
        const [x, y, width, height] = ["x", "y", "width", "height"].map(
          (name) => {
            const pattern = new RegExp(` ${name}="([^"]*)"`);
            return getNumberFromMarkup({ markup: rect, pattern });
          },
        );
        return { left: x, top: y, right: x + width, bottom: y + height };
      })
    : undefined;
}

/** Points along a hand-drawn curve, close enough to measure it by. */
function _getCurvePoints([start, first, second, end]: Point[]): Point[] {
  return Array.from({ length: 65 }, (_, index) => {
    const t = index / 64;
    const mix = (axis: "x" | "y"): number => {
      return (
        (1 - t) ** 3 * start[axis] +
        3 * (1 - t) ** 2 * t * first[axis] +
        3 * (1 - t) * t ** 2 * second[axis] +
        t ** 3 * end[axis]
      );
    };
    return { x: mix("x"), y: mix("y") };
  });
}

/** Each point's distance along its curve from the curve's start. */
function _getDistances(points: readonly Point[]): number[] {
  return points.reduce<number[]>((all, { x, y }, index) => {
    const last = points[index - 1] ?? { x, y };
    return [...all, (all.at(-1) ?? 0) + Math.hypot(x - last.x, y - last.y)];
  }, []);
}

/**
 * Where a hand-drawn route has paint, as a browser would put it there. A
 * dash starts over on every stroke of a path, whatever came before it, and a
 * clip takes away what lies outside its boxes.
 */
export function getPaintedRoutePointsFromMarkup({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): Point[] {
  const route = getGroupFromMarkup({ markup, marker });
  const boxes = _getRouteClipBoxes(route);
  const line = route.match(/<path d="(M[^"a-zHVZ]*)" stroke="#[^>]*>/);
  assert.ok(line, `${marker} has no hand-drawn line`);
  const [{ points }] = getHandDrawnInkFromMarkup(line[0]);
  const curves = Array.from({ length: points.length / 4 }, (_, index) => {
    return _getCurvePoints(points.slice(4 * index, 4 * index + 4));
  });
  const total = curves.reduce((sum, curve) => {
    return sum + _getDistances(curve).at(-1)!;
  }, 0);
  const getAttribute = (name: string): number | undefined => {
    const value = line[0].match(new RegExp(` ${name}="([^"]*)"`))?.[1];
    return value === undefined ? undefined : Number(value);
  };
  const dash = getAttribute("stroke-dasharray");
  const offset = getAttribute("stroke-dashoffset") ?? 0;
  const scale = (getAttribute("pathLength") ?? total) / total;
  return curves.flatMap((curve) => {
    const distances = _getDistances(curve);
    return curve.filter(({ x, y }, index) => {
      const position = offset + distances[index] * scale;
      const isDashed = dash === undefined || position % (2 * dash) < dash;
      const isUnclipped =
        !boxes ||
        boxes.some(({ left, top, right, bottom }) => {
          return x >= left && x <= right && y >= top && y <= bottom;
        });
      return isDashed && isUnclipped;
    });
  });
}
