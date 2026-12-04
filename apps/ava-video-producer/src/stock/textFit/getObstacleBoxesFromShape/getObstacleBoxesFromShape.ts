import { prop } from "@avandar/utils";
import { match } from "ts-pattern";
import { getStrokeObstacleBoxes } from "../../primitives/getStrokeObstacleBoxes";
import type { SketchShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { StrokePoint } from "../../primitives/getStrokeObstacleBoxes";

type Polyline = { points: StrokePoint[]; closed: boolean };

type PathState = {
  polylines: Polyline[];
  current: StrokePoint[];
  point: StrokePoint;
  start: StrokePoint;
  control: StrokePoint | undefined;
};

/** One path command with exactly the arguments it takes. */
type PathCommand = { command: string; values: number[] };

/** A command letter and the number tokens that follow it. */
type PathSegment = { command: string; numbers: string[] };

/** The commands read from a path, and whether reading stopped early. */
type ParsedCommands = { commands: PathCommand[]; isComplete: boolean };

type RoundOutlineOptions = { cx: number; cy: number; rx: number; ry: number };

type ObstacleBoxesOptions = {
  shape: SketchShape;
  halfStroke: number;
  isOpaquelyFilled?: boolean;
};

const CURVE_SAMPLES = 12;
const ROUND_SIDES = 24;
const TOKEN = /([A-Za-z])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gu;
const COMMAND_LETTER = /[A-Za-z]/u;

/** How many numbers each path command takes. */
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

function _getRoundOutline({
  cx,
  cy,
  rx,
  ry,
}: Readonly<RoundOutlineOptions>): Polyline {
  return {
    closed: true,
    points: Array.from({ length: ROUND_SIDES }, (_unused, index) => {
      const angle = (index / ROUND_SIDES) * Math.PI * 2;
      return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
    }),
  };
}

/** De Casteljau's construction: interpolates each level down to one point. */
function _getBezierPoint({
  controls,
  curveProgress,
}: Readonly<{
  controls: readonly StrokePoint[];
  curveProgress: number;
}>): StrokePoint {
  if (controls.length === 1) {
    return controls[0];
  }
  return _getBezierPoint({
    controls: controls.slice(1).map((point, index) => {
      const previousPoint = controls[index];
      return {
        x: previousPoint.x + (point.x - previousPoint.x) * curveProgress,
        y: previousPoint.y + (point.y - previousPoint.y) * curveProgress,
      };
    }),
    curveProgress,
  });
}

function _sampleBezier(controls: readonly StrokePoint[]): StrokePoint[] {
  return Array.from({ length: CURVE_SAMPLES }, (_unused, index) => {
    return _getBezierPoint({
      controls,
      curveProgress: (index + 1) / CURVE_SAMPLES,
    });
  });
}

function _finish({
  state,
  closed,
}: Readonly<{ state: PathState; closed: boolean }>): void {
  if (state.current.length > 1) {
    state.polylines.push({ points: state.current, closed });
  }
  state.current = [];
}

function _moveTo({
  state,
  point,
}: Readonly<{ state: PathState; point: StrokePoint }>): void {
  _finish({ state, closed: false });
  state.current = [point];
  state.point = point;
  state.start = point;
}

function _lineTo({
  state,
  point,
}: Readonly<{ state: PathState; point: StrokePoint }>): void {
  if (state.current.length === 0) {
    state.current = [state.point];
  }
  state.current.push(point);
  state.point = point;
  state.control = undefined;
}

function _curveTo({
  state,
  controls,
  reflect,
}: Readonly<{
  state: PathState;
  controls: readonly StrokePoint[];
  reflect: StrokePoint;
}>): void {
  if (state.current.length === 0) {
    state.current = [state.point];
  }
  state.current.push(..._sampleBezier([state.point, ...controls]));
  state.point = controls[controls.length - 1];
  state.control = reflect;
}

function _closePath(state: PathState): void {
  state.current.push(state.start);
  _finish({ state, closed: true });
  state.point = state.start;
}

function _applyCommand({
  state,
  pathCommand,
}: Readonly<{ state: PathState; pathCommand: PathCommand }>): void {
  const { command, values } = pathCommand;
  const base = command === command.toLowerCase() ? state.point : { x: 0, y: 0 };
  const at = (valueIndex: number): StrokePoint => {
    return {
      x: base.x + values[valueIndex],
      y: base.y + values[valueIndex + 1],
    };
  };
  const kind = command.toLowerCase();
  if (kind === "z") {
    _closePath(state);
  } else if (kind === "m") {
    _moveTo({ state, point: at(0) });
  } else if (kind === "l") {
    _lineTo({ state, point: at(0) });
  } else if (kind === "h") {
    _lineTo({ state, point: { x: base.x + values[0], y: state.point.y } });
  } else if (kind === "v") {
    _lineTo({ state, point: { x: state.point.x, y: base.y + values[0] } });
  } else if (kind === "a") {
    _lineTo({ state, point: at(5) });
  } else if (kind === "q") {
    _curveTo({ state, controls: [at(0), at(2)], reflect: at(0) });
  } else if (kind === "t") {
    const previous = state.control ?? state.point;
    const control = {
      x: 2 * state.point.x - previous.x,
      y: 2 * state.point.y - previous.y,
    };
    _curveTo({ state, controls: [control, at(0)], reflect: control });
  } else if (kind === "c") {
    _curveTo({ state, controls: [at(0), at(2), at(4)], reflect: at(2) });
  }
}

/** Groups tokens under the command letter before them. */
function _getPathSegments(tokens: readonly string[]): PathSegment[] {
  return tokens.reduce<PathSegment[]>((segments, token) => {
    const lastSegment = segments.at(-1);
    if (COMMAND_LETTER.test(token)) {
      segments.push({ command: token, numbers: [] });
    } else if (lastSegment) {
      lastSegment.numbers.push(token);
    } else {
      segments.push({ command: "", numbers: [token] });
    }
    return segments;
  }, []);
}

/** The command a run of implicit argument groups after the first repeats. */
function _getRepeatedCommand(command: string): string {
  return command === "m" ? "l" : command === "M" ? "L" : command;
}

/** Splits one segment into commands, stopping at a malformed group. */
function _getSegmentCommands(segment: Readonly<PathSegment>): ParsedCommands {
  const numArguments = ARGUMENTS[segment.command.toLowerCase()];
  if (numArguments === undefined) {
    return { commands: [], isComplete: false };
  }
  if (numArguments === 0) {
    return {
      commands: [{ command: segment.command, values: [] }],
      isComplete: segment.numbers.length === 0,
    };
  }
  const groups = Array.from(
    { length: Math.ceil(segment.numbers.length / numArguments) },
    (_unused, groupIndex) => {
      return segment.numbers
        .slice(groupIndex * numArguments, (groupIndex + 1) * numArguments)
        .map(Number);
    },
  );
  const invalidIndex = groups.findIndex((values) => {
    return values.length !== numArguments || !values.every(Number.isFinite);
  });
  const validGroups =
    invalidIndex === -1 ? groups : groups.slice(0, invalidIndex);
  return {
    commands: validGroups.map((values, groupIndex) => {
      return {
        command:
          groupIndex === 0
            ? segment.command
            : _getRepeatedCommand(segment.command),
        values,
      };
    }),
    isComplete: invalidIndex === -1,
  };
}

/** Reads every well-formed command up to the first malformed one. */
function _getPathCommands(pathData: string): ParsedCommands {
  const parsedSegments = _getPathSegments(pathData.match(TOKEN) ?? []).map(
    _getSegmentCommands,
  );
  const incompleteIndex = parsedSegments.findIndex((parsed) => {
    return !parsed.isComplete;
  });
  const keptSegments =
    incompleteIndex === -1
      ? parsedSegments
      : parsedSegments.slice(0, incompleteIndex + 1);
  return {
    commands: keptSegments.flatMap(prop("commands")),
    isComplete: incompleteIndex === -1,
  };
}

/** Flattens straight, quadratic and cubic path commands into polylines. */
function _getPathPolylines(pathData: string): Polyline[] {
  const origin = { x: 0, y: 0 };
  const state: PathState = {
    polylines: [],
    current: [],
    point: origin,
    start: origin,
    control: undefined,
  };
  const { commands, isComplete } = _getPathCommands(pathData);
  commands.forEach((pathCommand) => {
    _applyCommand({ state, pathCommand });
  });
  if (isComplete) {
    _finish({ state, closed: false });
  }
  return state.polylines;
}

function _getPolylines(shape: SketchShape): Polyline[] {
  return match(shape)
    .with({ kind: "rect" }, (rect) => {
      return [
        {
          closed: true,
          points: [
            { x: rect.x, y: rect.y },
            { x: rect.x + rect.width, y: rect.y },
            { x: rect.x + rect.width, y: rect.y + rect.height },
            { x: rect.x, y: rect.y + rect.height },
          ],
        },
      ];
    })
    .with({ kind: "circle" }, (circle) => {
      return [
        _getRoundOutline({
          cx: circle.cx,
          cy: circle.cy,
          rx: circle.r,
          ry: circle.r,
        }),
      ];
    })
    .with({ kind: "ellipse" }, (ellipse) => {
      return [_getRoundOutline(ellipse)];
    })
    .with({ kind: "line" }, (line) => {
      return [
        {
          closed: false,
          points: [
            { x: line.x1, y: line.y1 },
            { x: line.x2, y: line.y2 },
          ],
        },
      ];
    })
    .with({ kind: "path" }, (path) => {
      return _getPathPolylines(path.d);
    })
    .exhaustive();
}

function _getBounds(points: readonly StrokePoint[]): StockObstacleBox {
  const xs = points.map(prop("x"));
  const ys = points.map(prop("y"));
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
export function getObstacleBoxesFromShape({
  shape,
  halfStroke,
  isOpaquelyFilled = false,
}: Readonly<ObstacleBoxesOptions>): StockObstacleBox[] {
  return _getPolylines(shape).flatMap(({ points, closed }) => {
    const edges = getStrokeObstacleBoxes({ points, halfStroke, closed });
    return isOpaquelyFilled && closed && shape.kind === "rect"
      ? [...edges, _getBounds(points)]
      : edges;
  });
}
