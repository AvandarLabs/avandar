import assert from "node:assert/strict";

type Point = { x: number; y: number };

/** One line or curve of a path, with its ends and control points. */
export type PathSegment = { points: Point[]; isStraight: boolean };

const ARITY: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4 };

type Pen = { at: Point; start: Point; segments: PathSegment[] };

function _drawTo({
  pen,
  points,
}: Readonly<{ pen: Pen; points: readonly Point[] }>): Pen {
  // Appended in place: copying the list for every segment would make a long
  // path cost the square of its length.
  pen.segments.push({
    points: [pen.at, ...points],
    isStraight: points.length === 1,
  });
  return { ...pen, at: points[points.length - 1] };
}

function _runCommand({
  pen,
  letter,
  values,
}: Readonly<{ pen: Pen; letter: string; values: readonly number[] }>): Pen {
  const command = letter.toUpperCase();
  const base = letter === command ? { x: 0, y: 0 } : pen.at;
  if (command === "H") {
    return _drawTo({ pen, points: [{ x: base.x + values[0], y: pen.at.y }] });
  }
  if (command === "V") {
    return _drawTo({ pen, points: [{ x: pen.at.x, y: base.y + values[0] }] });
  }
  const points = values.flatMap((x, index) => {
    return index % 2 === 0
      ? [{ x: base.x + x, y: base.y + values[index + 1] }]
      : [];
  });
  return command === "M"
    ? { ...pen, at: points[0], start: points[0] }
    : _drawTo({ pen, points });
}

/** The lines and curves of a path. Arcs are not supported. */
export function getSegmentsFromPath(d: string): PathSegment[] {
  const pen = [...d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)].reduce<Pen>(
    (current, [, letter, rest]) => {
      if (letter.toUpperCase() === "Z") {
        return _drawTo({ pen: current, points: [current.start] });
      }
      const arity = ARITY[letter.toUpperCase()];
      assert.ok(arity, `Unsupported path command ${letter} in ${d}`);
      const values = (rest.match(/-?(?:\d*\.)?\d+(?:e-?\d+)?/g) ?? []).map(
        Number,
      );
      return Array.from({ length: values.length / arity }, (_, index) => {
        return values.slice(index * arity, (index + 1) * arity);
      }).reduce((drawnPen, chunk, index) => {
        // Further pairs after a move are lines.
        const isLine = index > 0 && letter.toUpperCase() === "M";
        const drawn = letter === "M" ? "L" : "l";
        return _runCommand({
          pen: drawnPen,
          letter: isLine ? drawn : letter,
          values: chunk,
        });
      }, current);
    },
    { at: { x: 0, y: 0 }, start: { x: 0, y: 0 }, segments: [] },
  );
  return pen.segments;
}
