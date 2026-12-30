import assert from "node:assert/strict";
import { getServiceInkFromMarkup } from "./getServiceInkFromMarkup";
import { getMarked } from "./serviceStage";
import type { Input } from "../../ChosenServiceAccess.schema";
import type { ServiceInk } from "./getServiceInkFromMarkup";

type Point = { x: number; y: number };

/**
 * The painted lines a person on the way to the chosen service goes on: the
 * forecourt, the way up from it, the unfolded ramp, and the threshold. Each
 * goes from left to right.
 */
export function getServiceFloor({
  ink,
  chosenId,
  hasRamp,
}: Readonly<{
  ink: readonly ServiceInk[];
  chosenId: string;
  hasRamp: boolean;
}>): Array<readonly [Point, Point]> {
  const [forecourt, route, threshold, ramp] = [
    getMarked({ ink, mark: "data-forecourt" }),
    getMarked({ ink, mark: "data-access-route", value: chosenId }),
    getMarked({ ink, mark: "data-threshold", value: chosenId }),
    hasRamp ? getMarked({ ink, mark: "data-barrier", value: chosenId }) : [],
  ].map((shapes) => {
    return shapes.flatMap(({ lines }) => {
      return lines.flatMap((line) => {
        return line.slice(1).map((point, index) => {
          return [line[index], point] as const;
        });
      });
    });
  });
  const [wayUp] = route;
  // The forecourt goes on past the way up, and the ends of the landing and of
  // the step stand upright. Nobody goes on any of them.
  const reached = forecourt.map(([start]) => {
    return [start, wayUp[0]] as const;
  });
  const [slope, sill] = [route, threshold].map((lines) => {
    return lines.filter(([start, end]) => {
      return start.x !== end.x;
    });
  });
  return [...reached, ...slope, ...ramp, ...sill].map(([start, end]) => {
    return start.x <= end.x ? [start, end] : [end, start];
  });
}

/** The same lines, read from a scene that is drawn once the way is clear. */
export function getServiceFloorFromMarkup({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): Array<readonly [Point, Point]> {
  return getServiceFloor({
    ink: getServiceInkFromMarkup(markup),
    chosenId: input.chosenServiceId,
    hasRamp: input.accessChange === "unfold-ramp",
  });
}

/** How high the uppermost of some floor lines is at a place. */
export function getFloorY({
  x,
  segments,
}: Readonly<{
  x: number;
  segments: ReadonlyArray<readonly [Point, Point]>;
}>): number {
  const heights = segments
    .filter(([start, end]) => {
      return x >= start.x && x <= end.x;
    })
    .map(([start, end]) => {
      return start.y + ((x - start.x) * (end.y - start.y)) / (end.x - start.x);
    });
  assert.ok(heights.length > 0, `there is no floor at ${x}`);
  return Math.min(...heights);
}
