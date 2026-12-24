/** A point of a line, in stage pixels. */
export type LinePoint = Readonly<{ x: number; y: number }>;

/** Pixels between the points a curve is read at. */
const STEP = 2;

type Command = Readonly<{ kind: string; points: readonly LinePoint[] }>;

function _listCommands(d: string): Command[] {
  return d.match(/[MLC][^MLC]*/g)!.map((command) => {
    const numbers = command
      .slice(1)
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    return {
      kind: command[0],
      points: Array.from({ length: numbers.length / 2 }, (_, index) => {
        return { x: numbers[2 * index], y: numbers[2 * index + 1] };
      }),
    };
  });
}

function _getDistance({
  from,
  to,
}: Readonly<Record<"from" | "to", LinePoint>>): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** Points along a cubic after its start. */
function _listCurvePoints(curve: readonly LinePoint[]): LinePoint[] {
  const [start, first, second, end] = curve;
  const reach =
    _getDistance({ from: start, to: first }) +
    _getDistance({ from: first, to: second }) +
    _getDistance({ from: second, to: end });
  const numSteps = Math.max(1, Math.ceil(reach / STEP));
  return Array.from({ length: numSteps }, (_, index) => {
    const t = (index + 1) / numSteps;
    const rest = 1 - t;
    const mix = (axis: "x" | "y") => {
      return (
        rest ** 3 * start[axis] +
        3 * rest ** 2 * t * first[axis] +
        3 * rest * t ** 2 * second[axis] +
        t ** 3 * end[axis]
      );
    };
    return { x: mix("x"), y: mix("y") };
  });
}

/**
 * One continuous line along an SVG path of `M`, `L` and `C` commands, as close
 * points, so that a line can be cut at any length and its tip stands on what is
 * painted.
 *
 * A hand-drawn path from RoughJS draws every piece twice, each time from its
 * own start. The line follows the first stroke of each piece and goes on from
 * where the last one ended, without the small gaps between them.
 */
export function getLineFromPath(d: string): LinePoint[] {
  const { line } = _listCommands(d).reduce<{
    line: LinePoint[];
    stroke: number;
  }>(
    ({ line: drawn, stroke }, { kind, points }) => {
      if (kind === "M") {
        return { line: drawn.length ? drawn : [...points], stroke: stroke + 1 };
      }
      const isRepeated = stroke % 2 === 1;
      const start = drawn[drawn.length - 1];
      const added =
        kind === "C" ? _listCurvePoints([start, ...points]) : points;
      return { line: isRepeated ? drawn : [...drawn, ...added], stroke };
    },
    { line: [], stroke: -1 },
  );
  return line;
}

/** How long a line is. */
export function getLineLength(line: readonly LinePoint[]): number {
  return line.slice(1).reduce((sum, point, index) => {
    return sum + _getDistance({ from: line[index], to: point });
  }, 0);
}

/** The first part of a line, up to a length. Its last point is the tip. */
export function getLineUntil({
  line,
  length,
}: Readonly<{ line: readonly LinePoint[]; length: number }>): LinePoint[] {
  const { cut } = line.slice(1).reduce<{ cut: LinePoint[]; left: number }>(
    ({ cut: drawn, left }, point) => {
      if (left <= 0) {
        return { cut: drawn, left };
      }
      const from = drawn[drawn.length - 1];
      const distance = _getDistance({ from, to: point });
      const share = distance > left ? left / distance : 1;
      const end = {
        x: from.x + (point.x - from.x) * share,
        y: from.y + (point.y - from.y) * share,
      };
      return { cut: [...drawn, end], left: left - distance };
    },
    { cut: [line[0]], left: length },
  );
  return cut;
}
