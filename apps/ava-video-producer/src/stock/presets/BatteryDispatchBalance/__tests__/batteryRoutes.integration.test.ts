/** A route is as far along as the energy it stands for. */
import assert from "node:assert/strict";
import test from "node:test";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { drawBattery, getQuarterFrames } from "./batteryStage";
import { readBatteryFrame } from "./readBatteryFrame";

type Point = { x: number; y: number };

/** The boxes a hand-drawn line's own clip lets paint through. */
function _getClipBoxes({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>) {
  const [clip] =
    markup.match(new RegExp(`<clipPath id="${id}">.*?</clipPath>`)) ?? [];
  assert.ok(clip, `the clip ${id} is not drawn`);
  return [...clip.matchAll(/<rect[^>]*>/g)].map(([rect]) => {
    const [x, y, width, height] = ["x", "y", "width", "height"].map((name) => {
      return Number(rect.match(new RegExp(` ${name}="([^"]*)"`))![1]);
    });
    return { left: x, top: y, right: x + width, bottom: y + height };
  });
}

/** Points along one hand-drawn curve, close enough to measure it by. */
function _getCurvePoints([start, first, second, end]: Point[]): Point[] {
  return Array.from({ length: 129 }, (_, index) => {
    const t = index / 128;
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

function _getDistances(points: readonly Point[]): number[] {
  return points.reduce<number[]>((all, { x, y }, index) => {
    const last = points[index - 1] ?? { x, y };
    return [...all, (all.at(-1) ?? 0) + Math.hypot(x - last.x, y - last.y)];
  }, []);
}

/**
 * Where the bright delivery line has paint under a hand-drawn theme, as a
 * browser would put it there. A dash starts over on every stroke of a path,
 * and a clip takes away what lies outside its boxes.
 */
function _getPaintedDeliveryPoints(markup: string): Point[] {
  const [line] =
    markup.match(/<path d="M[^"]*"[^>]*data-delivery-path="true"[^>]*>/) ?? [];
  assert.ok(line, "the delivery has no hand-drawn line");
  const [{ points }] = getHandDrawnInkFromMarkup(line);
  const curves = Array.from({ length: points.length / 4 }, (_, index) => {
    return _getCurvePoints(points.slice(4 * index, 4 * index + 4));
  });
  const total = curves.reduce((sum, curve) => {
    return sum + _getDistances(curve).at(-1)!;
  }, 0);
  const get = (name: string): number | undefined => {
    const value = line.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
    return value === undefined ? undefined : Number(value);
  };
  const dash = get("stroke-dasharray");
  const before = markup.slice(0, markup.indexOf(line));
  const id = before.match(/clip-path="url\(#([^)]*)\)"[^/]*$/)?.[1];
  const boxes = id ? _getClipBoxes({ markup, id }) : undefined;
  return curves.flatMap((curve) => {
    const distances = _getDistances(curve);
    return curve.filter(({ x, y }, index) => {
      const position =
        (get("stroke-dashoffset") ?? 0) +
        distances[index] * ((get("pathLength") ?? total) / total);
      return (
        (dash === undefined || position % (2 * dash) < dash) &&
        (!boxes ||
          boxes.some(({ left, top, right, bottom }) => {
            return x >= left && x <= right && y >= top && y <= bottom;
          }))
      );
    });
  });
}

["rough-lines", "wildest-lines"].forEach((themeName) => {
  test(`${themeName}: a hand-drawn delivery is as far along as the energy that left`, () => {
    const whole = _getPaintedDeliveryPoints(
      drawBattery({ frame: 112, themeName }),
    ).map(({ x }) => {
      return x;
    });
    const [start, end] = [Math.min(...whole), Math.max(...whole)];
    // The battery's right edge, and the outline around it.
    assert.ok(start >= 562 && start <= 567, `starts at ${start}`);
    getQuarterFrames({ from: 84, to: 111 }).forEach((frame) => {
      const markup = drawBattery({ frame, themeName });
      const { fillHeight } = readBatteryFrame(markup);
      const share = 1 - fillHeight / ((150 * 9) / 12);
      const reached = Math.max(
        start,
        ..._getPaintedDeliveryPoints(markup).map(({ x }) => {
          return x;
        }),
      );
      const expected = start + share * (928 - start);
      assert.ok(
        Math.abs(reached - Math.min(end, expected)) <= 4,
        `f${frame}: drawn to ${reached}, energy to ${expected}`,
      );
    });
  });
});
