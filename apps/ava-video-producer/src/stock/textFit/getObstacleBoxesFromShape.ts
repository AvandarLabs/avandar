import { getStrokeObstacleBoxes } from "../primitives/getStrokeObstacleBoxes";
import type { SketchShape } from "../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { StockObstacleBox } from "../primitives/getBoundsClearedOfObstacles";
import type { StrokePoint } from "../primitives/getStrokeObstacleBoxes";

type Polyline = Readonly<{ points: StrokePoint[]; closed: boolean }>;

const CURVE_SAMPLES = 12;
const ROUND_SIDES = 24;
const TOKEN = /([A-Za-z])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gu;

function _getRoundOutline(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): Polyline {
  return {
    closed: true,
    points: Array.from({ length: ROUND_SIDES }, (_unused, index) => {
      const angle = (index / ROUND_SIDES) * Math.PI * 2;
      return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
    }),
  };
}

function _sampleBezier(controls: readonly StrokePoint[]): StrokePoint[] {
  return Array.from({ length: CURVE_SAMPLES }, (_unused, index) => {
    const t = (index + 1) / CURVE_SAMPLES;
    let level = [...controls];
    while (level.length > 1) {
      level = level.slice(1).map((point, at) => {
        return {
          x: level[at].x + (point.x - level[at].x) * t,
          y: level[at].y + (point.y - level[at].y) * t,
        };
      });
    }
    return level[0];
  });
}

type PathState = {
  polylines: Polyline[];
  current: StrokePoint[];
  point: StrokePoint;
  start: StrokePoint;
  control: StrokePoint | undefined;
};

function _finish(
  state: PathState,
  { closed }: Readonly<{ closed: boolean }>,
): void {
  if (state.current.length > 1) {
    state.polylines.push({ points: state.current, closed });
  }
  state.current = [];
}

function _moveTo(state: PathState, point: StrokePoint): void {
  _finish(state, { closed: false });
  state.current = [point];
  state.point = point;
  state.start = point;
}

function _lineTo(state: PathState, point: StrokePoint): void {
  if (state.current.length === 0) {
    state.current = [state.point];
  }
  state.current.push(point);
  state.point = point;
  state.control = undefined;
}

function _curveTo(
  state: PathState,
  controls: readonly StrokePoint[],
  reflect: StrokePoint,
): void {
  if (state.current.length === 0) {
    state.current = [state.point];
  }
  state.current.push(..._sampleBezier([state.point, ...controls]));
  state.point = controls[controls.length - 1];
  state.control = reflect;
}

function _readNumbers(tokens: readonly string[], from: number, count: number) {
  const values = tokens.slice(from, from + count).map(Number);
  return values.length === count && values.every(Number.isFinite)
    ? values
    : undefined;
}

const ARGUMENTS: Record<string, number> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  q: 4,
  t: 2,
  c: 6,
  a: 7,
  z: 0,
};

function _applyCommand(
  state: PathState,
  command: string,
  values: readonly number[],
): void {
  const relative = command === command.toLowerCase();
  const base = relative ? state.point : { x: 0, y: 0 };
  const at = (x: number, y: number): StrokePoint => {
    return { x: base.x + x, y: base.y + y };
  };
  const kind = command.toLowerCase();
  if (kind === "m") {
    _moveTo(state, at(values[0], values[1]));
  } else if (kind === "l") {
    _lineTo(state, at(values[0], values[1]));
  } else if (kind === "h") {
    _lineTo(state, { x: base.x + values[0], y: state.point.y });
  } else if (kind === "v") {
    _lineTo(state, { x: state.point.x, y: base.y + values[0] });
  } else if (kind === "a") {
    _lineTo(state, at(values[5], values[6]));
  } else if (kind === "q") {
    const control = at(values[0], values[1]);
    _curveTo(state, [control, at(values[2], values[3])], control);
  } else if (kind === "t") {
    const previous = state.control ?? state.point;
    const control = {
      x: 2 * state.point.x - previous.x,
      y: 2 * state.point.y - previous.y,
    };
    _curveTo(state, [control, at(values[0], values[1])], control);
  } else if (kind === "c") {
    const second = at(values[2], values[3]);
    _curveTo(
      state,
      [at(values[0], values[1]), second, at(values[4], values[5])],
      second,
    );
  }
}

/** Flattens straight, quadratic and cubic path commands into polylines. */
function _getPathPolylines(d: string): Polyline[] {
  const tokens = d.match(TOKEN) ?? [];
  const origin = { x: 0, y: 0 };
  const state: PathState = {
    polylines: [],
    current: [],
    point: origin,
    start: origin,
    control: undefined,
  };
  let index = 0;
  while (index < tokens.length) {
    const command = tokens[index++];
    const count = ARGUMENTS[command.toLowerCase()];
    if (count === undefined) {
      return state.polylines;
    }
    if (count === 0) {
      state.current.push(state.start);
      _finish(state, { closed: true });
      state.point = state.start;
      continue;
    }
    let repeat = command;
    while (index < tokens.length && !/[A-Za-z]/u.test(tokens[index])) {
      const values = _readNumbers(tokens, index, count);
      if (!values) {
        return state.polylines;
      }
      _applyCommand(state, repeat, values);
      index += count;
      repeat = command === "m" ? "l" : command === "M" ? "L" : command;
    }
  }
  _finish(state, { closed: false });
  return state.polylines;
}

function _getPolylines(shape: SketchShape): Polyline[] {
  switch (shape.kind) {
    case "rect":
      return [
        {
          closed: true,
          points: [
            { x: shape.x, y: shape.y },
            { x: shape.x + shape.width, y: shape.y },
            { x: shape.x + shape.width, y: shape.y + shape.height },
            { x: shape.x, y: shape.y + shape.height },
          ],
        },
      ];
    case "circle":
      return [_getRoundOutline(shape.cx, shape.cy, shape.r, shape.r)];
    case "ellipse":
      return [_getRoundOutline(shape.cx, shape.cy, shape.rx, shape.ry)];
    case "line":
      return [
        {
          closed: false,
          points: [
            { x: shape.x1, y: shape.y1 },
            { x: shape.x2, y: shape.y2 },
          ],
        },
      ];
    case "path":
      return _getPathPolylines(shape.d);
  }
}

function _getBounds(points: readonly StrokePoint[]): StockObstacleBox {
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

/**
 * Returns the boxes a stroked shape paints, as edge boxes rather than a
 * filled region, so text enclosed by the shape is not an overlap. Curves are
 * sampled, and an arc is a straight line to its end point.
 */
export function getObstacleBoxesFromShape(
  shape: SketchShape,
  halfStroke: number,
  { isOpaquelyFilled = false }: Readonly<{ isOpaquelyFilled?: boolean }> = {},
): StockObstacleBox[] {
  return _getPolylines(shape).flatMap(({ points, closed }) => {
    const edges = getStrokeObstacleBoxes({ points, halfStroke, closed });
    return isOpaquelyFilled && closed && shape.kind === "rect"
      ? [...edges, _getBounds(points)]
      : edges;
  });
}
