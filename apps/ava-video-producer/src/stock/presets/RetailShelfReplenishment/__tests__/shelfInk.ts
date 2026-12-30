import assert from "node:assert/strict";
import type { Point, ShelfFrame } from "./readShelfFrame";

/** The edges of something painted, or of a good or a person. */
export type Box = { left: number; right: number; top: number; bottom: number };

/** Reads the straight lines of the one path that carries a marker. */
export function getLinesFromMarkup({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): Array<[Point, Point]> {
  const paths = [
    ...markup.matchAll(
      new RegExp(`<path (?=[^>]*${marker}="true")[^>]*?\\bd="([^"]+)"`, "g"),
    ),
  ];
  assert.equal(paths.length, 1, `one path is marked ${marker}`);
  const { lines } = [
    ...paths[0][1].matchAll(/([MLHV])([-\d.]+)(?: ([-\d.]+))?/g),
  ].reduce<{ at: Point; lines: Array<[Point, Point]> }>(
    ({ at, lines: found }, [, command, first, second]) => {
      const to = {
        x: command === "V" ? at.x : Number(first),
        y: command === "H" ? at.y : Number(command === "V" ? first : second),
      };
      return {
        at: to,
        lines: command === "M" ? found : [...found, [at, to]],
      };
    },
    { at: { x: 0, y: 0 }, lines: [] },
  );
  return lines;
}

/** The box around a line, or around any other points. */
export function getBoxAround(points: readonly Point[]): Box {
  const xs = points.map(({ x }) => {
    return x;
  });
  const ys = points.map(({ y }) => {
    return y;
  });
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

/** A good is 24 wide and 28 high around its middle, without its outline. */
export function getUnitBox({ x, y }: Readonly<Point>): Box {
  return { left: x - 12, right: x + 12, top: y - 14, bottom: y + 14 };
}

/** The head and the body of a person, outlines included, as two boxes. */
export function getPersonBoxes({
  person: { shoulder, size },
  hasBadge,
  stroke,
}: Readonly<{
  person: ShelfFrame["retailer"];
  hasBadge: boolean;
  /** The glyph's own line weight before it is scaled to its size. */
  stroke: number;
}>): Box[] {
  const scale = size / 48;
  const getBox = (box: Readonly<Box>): Box => {
    return {
      left: shoulder.x + (box.left - stroke / 2) * scale,
      right: shoulder.x + (box.right + stroke / 2) * scale,
      top: shoulder.y + (box.top - stroke / 2) * scale,
      bottom: shoulder.y + (box.bottom + stroke / 2) * scale,
    };
  };
  return [
    getBox({ left: -7, right: 7, top: -21, bottom: -7 }),
    getBox({ left: -10, right: hasBadge ? 19 : 10, top: -4, bottom: 25 }),
  ];
}

/** How far apart two boxes are. Negative when they overlap both ways. */
export function getGap(first: Readonly<Box>, second: Readonly<Box>): number {
  return Math.max(
    second.left - first.right,
    first.left - second.right,
    second.top - first.bottom,
    first.top - second.bottom,
  );
}

/** Points close together along a line through some joints. */
export function getPointsAlong(joints: readonly Point[]): Point[] {
  return joints.slice(1).flatMap((to, index) => {
    const from = joints[index];
    const numSteps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 2);
    return Array.from({ length: numSteps + 1 }, (_, step) => {
      const share = numSteps === 0 ? 0 : step / numSteps;
      return {
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
      };
    });
  });
}
