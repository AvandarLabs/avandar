import { Motion } from "../../../motion";

type Point = { x: number; y: number };

/** The point a share of the way from one point to another one. */
export function mixPoints({
  t,
  from,
  to,
}: Readonly<{
  /** How far along the way: 0 at `from` and 1 at `to`. */
  t: number;
  from: Readonly<Point>;
  to: Readonly<Point>;
}>): Point {
  return {
    x: Motion.mix({ t, from: from.x, to: to.x }),
    y: Motion.mix({ t, from: from.y, to: to.y }),
  };
}
