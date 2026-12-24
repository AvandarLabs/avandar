import type { RacePoint, RaceShape } from "../raceGeometry/raceGeometry.types";

/** One bar's drawn body and the ground its paint is held inside. */
export type BarInk = Readonly<{
  /** The bar's position in the input, where the drawing names it. */
  index: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  shown: readonly RaceShape[];
  hidden: readonly RaceShape[];
}>;

/** A stretch of one upright cut, and the bars that are painted in it. */
export type InkRun = Readonly<{
  top: number;
  bottom: number;
  owners: readonly number[];
}>;

type Span = Readonly<{ top: number; bottom: number }>;
type InkCutOptions = Readonly<{
  bars: readonly BarInk[];
  /** Where the upright line stands. */
  x: number;
}>;

/** One drawn piece of a line: points close enough to call it straight. */
export type LinePiece = Readonly<{ points: RacePoint[]; width: number }>;

/** The body of a bar, whose opacity only this fill has. */
const BODY_FILL = `rect[fill-opacity="0.85"]`;
/** Points one curve of a hand-drawn line is read at. */
const CURVE_STEPS = 24;

/** Reads numbers from the attributes of one element. */
function _makeReader(element: Element): (name: string) => number {
  return (name) => {
    return Number(element.getAttribute(name) ?? 0);
  };
}

function _getPairs(numbers: readonly number[]): RacePoint[] {
  return numbers.flatMap((x, index) => {
    return index % 2 === 0 ? [{ x, y: numbers[index + 1] }] : [];
  });
}

function _getNumbers(text: string): number[] {
  return (text.match(/-?[\d.]+(?:e-?\d+)?/gu) ?? []).map(Number);
}

/** The closed shapes of a path: outlines, or rectangles drawn with H and V. */
function _getShapesFromPath(path: Element | null): RaceShape[] {
  return (path?.getAttribute("d") ?? "").split("Z").flatMap((part) => {
    const numbers = _getNumbers(part);
    if (!part.includes("H")) {
      return part ? [_getPairs(numbers)] : [];
    }
    const [left, top, right, bottom] = numbers;
    return [_getPairs([left, top, right, top, right, bottom, left, bottom])];
  });
}

/** Every bar body in a frame, in paint order. Bars at zero have none. */
export function getBarInk(root: Element): BarInk[] {
  return [...root.querySelectorAll(BODY_FILL)].map((body) => {
    const read = _makeReader(body);
    const [left, top] = [read("x"), read("y")];
    const box = {
      left,
      top,
      right: left + read("width"),
      bottom: top + read("height"),
    };
    const group = body.closest("[mask]");
    const mask = group?.querySelector("mask");
    const whole = [
      { x: box.left, y: box.top },
      { x: box.right, y: box.top },
      { x: box.right, y: box.bottom },
      { x: box.left, y: box.bottom },
    ];
    return {
      ...box,
      index: Number(group?.getAttribute("data-bar") ?? Number.NaN),
      shown: mask
        ? _getShapesFromPath(mask.querySelector(`path[fill="white"]`))
        : [whole],
      hidden: mask
        ? _getShapesFromPath(mask.querySelector(`path[fill="black"]`))
        : [],
    };
  });
}

/** Where an upright line enters and leaves a shape it cuts in one piece. */
function _getSpan({
  shape,
  x,
}: Readonly<{ shape: RaceShape; x: number }>): Span | undefined {
  const heights = shape.flatMap((from, index) => {
    const to = shape[(index + 1) % shape.length];
    return from.x <= x === to.x <= x
      ? []
      : [from.y + ((x - from.x) / (to.x - from.x)) * (to.y - from.y)];
  });
  return heights.length > 0
    ? { top: Math.min(...heights), bottom: Math.max(...heights) }
    : undefined;
}

type Cut = Readonly<{
  position: number;
  shown: readonly Span[];
  hidden: readonly Span[];
}>;

function _isInAny({
  spans,
  y,
}: Readonly<{ spans: readonly Span[]; y: number }>): boolean {
  return spans.some(({ top, bottom }) => {
    return y > top && y < bottom;
  });
}

function _getCuts({ bars, x }: InkCutOptions): Cut[] {
  return bars.flatMap((bar, position) => {
    if (x <= bar.left || x >= bar.right) {
      return [];
    }
    const getSpans = (shapes: readonly RaceShape[]): Span[] => {
      return shapes.flatMap((shape) => {
        return _getSpan({ shape, x }) ?? [];
      });
    };
    return [
      { position, shown: getSpans(bar.shown), hidden: getSpans(bar.hidden) },
    ];
  });
}

/** Who is painted where along one upright line, by position in paint order. */
export function getInkRuns(options: InkCutOptions): InkRun[] {
  const cuts = _getCuts(options);
  const edges = [
    ...new Set(
      cuts.flatMap(({ shown, hidden }) => {
        return [...shown, ...hidden].flatMap(({ top, bottom }) => {
          return [top, bottom];
        });
      }),
    ),
  ].sort((first, second) => {
    return first - second;
  });
  return edges.slice(1).map((bottom, row) => {
    const top = edges[row];
    const middle = (top + bottom) / 2;
    const owners = cuts.flatMap(({ position, shown, hidden }) => {
      return _isInAny({ spans: shown, y: middle }) &&
        !_isInAny({ spans: hidden, y: middle })
        ? [position]
        : [];
    });
    return { top, bottom, owners };
  });
}

/** The tallest unbroken stripe one bar shows along an upright line. */
export function getTallestStripe({
  runs,
  position,
}: Readonly<{ runs: readonly InkRun[]; position: number }>): number {
  const heights = runs.reduce<number[]>((grown, { top, bottom, owners }) => {
    const before = grown.at(-1) ?? 0;
    return grown.concat(owners.includes(position) ? before + bottom - top : 0);
  }, []);
  return Math.max(0, ...heights);
}

/** Whether a bar is painted at one point. */
export function isInkAt({
  bar,
  point: { x, y },
}: Readonly<{ bar: BarInk; point: RacePoint }>): boolean {
  return getInkRuns({ bars: [bar], x }).some(({ top, bottom, owners }) => {
    return owners.length > 0 && y > top && y < bottom;
  });
}

function _getCurvePoints(path: string): RacePoint[] {
  const [start, ...rest] = path.split("C");
  const [first] = _getPairs(_getNumbers(start));
  const curves = rest.map((curve) => {
    return _getPairs(_getNumbers(curve));
  });
  return [
    first,
    ...curves.flatMap(([a, b, end], index) => {
      const from = index === 0 ? first : curves[index - 1][2];
      return Array.from({ length: CURVE_STEPS }, (_, step) => {
        const t = (step + 1) / CURVE_STEPS;
        const getAt = (axis: "x" | "y"): number => {
          return (
            (1 - t) ** 3 * from[axis] +
            3 * (1 - t) ** 2 * t * a[axis] +
            3 * (1 - t) * t ** 2 * b[axis] +
            t ** 3 * end[axis]
          );
        };
        return { x: getAt("x"), y: getAt("y") };
      });
    }),
  ];
}

/** Every piece of the line from one bar to its callout, smooth or rough. */
export function getLeaderPieces({
  root,
  index,
}: Readonly<{ root: Element; index: number }>): LinePiece[] {
  const group = root.querySelector(`[data-bar-leader="${index}"]`);
  const lines = [...(group?.querySelectorAll("line") ?? [])].map((line) => {
    const read = _makeReader(line);
    return {
      width: read("stroke-width"),
      points: [
        { x: read("x1"), y: read("y1") },
        { x: read("x2"), y: read("y2") },
      ],
    };
  });
  const paths = [...(group?.querySelectorAll("path") ?? [])].flatMap((path) => {
    const width = _makeReader(path)("stroke-width");
    return (path.getAttribute("d") ?? "").split("M").flatMap((part) => {
      return part.includes("C")
        ? [{ width, points: _getCurvePoints(part) }]
        : [];
    });
  });
  return [...lines, ...paths];
}

/** Points along a piece, close enough together to miss no crossing. */
export function getPointsAlongPiece({ points }: LinePiece): RacePoint[] {
  return points.slice(1).flatMap((to, index) => {
    const from = points[index];
    const count = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 2) + 1;
    return Array.from({ length: count + 1 }, (_, step) => {
      const share = step / count;
      return {
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
      };
    });
  });
}

/** Bare ground between two lines, less than 0 where they touch. */
export function getRoomBetweenPieces({
  first,
  second,
}: Readonly<{ first: LinePiece; second: LinePiece }>): number {
  const others = second.points.slice(1).map((to, index) => {
    return { from: second.points[index], to };
  });
  const distances = getPointsAlongPiece(first).flatMap(({ x, y }) => {
    return others.map(({ from, to }) => {
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const share =
        ((x - from.x) * dx + (y - from.y) * dy) / (dx ** 2 + dy ** 2 || 1);
      const at = Math.min(1, Math.max(0, share));
      return Math.hypot(x - from.x - dx * at, y - from.y - dy * at);
    });
  });
  return Math.min(...distances) - (first.width + second.width) / 2;
}

/** The farthest any mark reaches from its middle, its outline included. */
export const MARK_REACH = 7.2;

/** The middle of one bar's mark, whichever shape it has. */
export function getMarkCenter(mark: Element): RacePoint {
  const shape = mark.firstElementChild;
  if (!shape) {
    throw new Error("The mark is empty.");
  }
  const read = _makeReader(shape);
  const points =
    shape.tagName.toLowerCase() === "circle"
      ? [{ x: read("cx"), y: read("cy") }]
      : shape.tagName.toLowerCase() === "rect"
        ? [
            { x: read("x"), y: read("y") },
            { x: read("x") + read("width"), y: read("y") + read("height") },
          ]
        : _getPairs(_getNumbers(shape.getAttribute("d") ?? ""));
  const getMiddle = (axis: "x" | "y"): number => {
    const places = points.map((point) => {
      return point[axis];
    });
    return (Math.min(...places) + Math.max(...places)) / 2;
  };
  return { x: getMiddle("x"), y: getMiddle("y") };
}
