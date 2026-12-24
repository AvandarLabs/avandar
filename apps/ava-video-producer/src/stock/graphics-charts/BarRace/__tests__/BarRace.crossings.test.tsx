import assert from "node:assert/strict";
import test from "node:test";
import {
  getBarInk,
  getInkRuns,
  getLeaderPieces,
  getMarkCenter,
  getPointsAlongPiece,
  getRoomBetweenPieces,
  isInkAt,
  MARK_REACH,
} from "./barRaceInk";
import {
  BAR_RACE_INPUTS,
  getElementFromMarkup,
  getFrames,
  renderBarRace,
} from "./barRaceMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { RacePoint } from "../raceGeometry/raceGeometry.types";
import type { BarInk, InkRun, LinePiece } from "./barRaceInk";

/** The least stripe a bar can be followed by. */
const LEAST_STRIPE = 3;
/** Where the callouts' marks end their lines. */
const CALLOUT_LINE_END = 763;

const WILDEST = { roughness: 3, bowing: 10, seed: 5, randomness: 10 };
const THEMES: readonly StockThemeExtreme[] = [
  { name: "classic", themeId: "classic", patches: [] },
  {
    name: "heaviest",
    themeId: "classic",
    patches: [
      {
        other: {
          video: { semantic: { stroke: { default: 12, scale: 3 } } },
        },
      },
    ],
  },
  {
    name: "wildest",
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: {
              sketch: { shape: WILDEST, box: WILDEST },
              stroke: { scale: 3 },
            },
          },
        },
      },
    ],
  },
];

const CROSSING_INPUTS = ["default", "against", "reversing", "equal"] as const;

/** Upright lines on either side of every bar's end, and in between. */
function _getCutXs(bars: readonly BarInk[]): number[] {
  const longest = Math.max(
    ...bars.map(({ right }) => {
      return right;
    }),
  );
  return [
    ...bars.flatMap(({ left, right }) => {
      return [left + 0.3, right - 0.3, right + 0.3, right + 2.7];
    }),
    ...getFrames({ from: 80.13, to: longest, step: 17 }),
  ];
}

/** The tallest unbroken stripe one bar shows along an upright line. */
function _getTallestStripe({
  runs,
  position,
}: Readonly<{ runs: readonly InkRun[]; position: number }>): number {
  const heights = runs.reduce<number[]>((grown, { top, bottom, owners }) => {
    const before = grown.at(-1) ?? 0;
    return grown.concat(owners.includes(position) ? before + bottom - top : 0);
  }, []);
  return Math.max(0, ...heights);
}

/** Points on both edges of a line, half its width off the middle. */
function _getEdgePoints(piece: LinePiece): RacePoint[] {
  const points = getPointsAlongPiece(piece);
  return points.slice(1).flatMap(({ x, y }, index) => {
    const from = points[index];
    const length = Math.hypot(x - from.x, y - from.y) || 1;
    const [dx, dy] = [(x - from.x) / length, (y - from.y) / length];
    return [-1, 1].map((side) => {
      return {
        x: x - (dy * side * piece.width) / 2,
        y: y + (dx * side * piece.width) / 2,
      };
    });
  });
}

CROSSING_INPUTS.forEach((name) => {
  test(`no two bars of ${name} paint one spot, and each keeps a stripe`, () => {
    getFrames({ from: 52, to: 116, step: 0.25 }).forEach((frame) => {
      const input = BAR_RACE_INPUTS[name];
      const markup = renderBarRace({ frame, input });
      const bars = getBarInk(getElementFromMarkup(markup));
      _getCutXs(bars).forEach((x) => {
        const runs = getInkRuns({ bars, x });
        const at = `f${frame} x${x.toFixed(1)}`;
        runs.forEach(({ owners, top }) => {
          assert.ok(owners.length < 2, `${at} y${top}: bars ${owners} overlap`);
        });
        bars.forEach(({ left, right }, position) => {
          if (x > left && x < right) {
            const stripe = _getTallestStripe({ runs, position });
            assert.ok(
              stripe >= LEAST_STRIPE,
              `${at}: bar ${position} keeps ${stripe}`,
            );
          }
        });
      });
    });
  });
});

/** One line's drawn pieces, and the bar it belongs to. */
type DrawnLine = Readonly<{ index: number; pieces: readonly LinePiece[] }>;

function _assertLineEndsAtCallout({ pieces }: DrawnLine): void {
  const xs = pieces.flatMap(({ points }) => {
    return points.map(({ x }) => {
      return x;
    });
  });
  const last = Math.max(0, ...xs);
  assert.ok(Math.abs(last - CALLOUT_LINE_END) < 2, `line ends at ${last}`);
}

function _assertLineClearsBars({
  line: { index, pieces },
  bars,
}: Readonly<{ line: DrawnLine; bars: readonly BarInk[] }>): void {
  const others = bars.filter((bar) => {
    return bar.index !== index;
  });
  pieces.flatMap(_getEdgePoints).forEach((point) => {
    const covered = others.find((bar) => {
      return isInkAt({ bar, point });
    });
    assert.equal(
      covered,
      undefined,
      `line ${index} runs over bar ${covered?.index} at ${point.x}`,
    );
  });
}

function _assertLinesClearEachOther(lines: readonly DrawnLine[]): void {
  lines.forEach(({ index, pieces }) => {
    const later = lines.slice(index + 1).flatMap((line) => {
      return line.pieces;
    });
    pieces.forEach((first) => {
      later.forEach((second) => {
        const room = getRoomBetweenPieces({ first, second });
        assert.ok(room > 0.5, `line ${index}: ${room} to a later one`);
      });
    });
  });
}

THEMES.forEach((extreme) => {
  CROSSING_INPUTS.forEach((name) => {
    test(`each bar of ${name} has a clear line to its name under ${extreme.name}`, () => {
      const input = BAR_RACE_INPUTS[name];
      const step = extreme.name === "wildest" ? 3 : 1;
      getFrames({ from: 12, to: 167, step }).forEach((frame) => {
        const root = getElementFromMarkup(
          renderBarRace({ frame, input, extreme }),
        );
        const bars = getBarInk(root);
        const lines = input.bars.map((_, index) => {
          return { index, pieces: getLeaderPieces({ root, index }) };
        });
        try {
          lines.forEach((line) => {
            _assertLineEndsAtCallout(line);
            _assertLineClearsBars({ line, bars });
          });
          _assertLinesClearEachOther(lines);
        } catch (error) {
          throw new Error(`f${frame}`, { cause: error });
        }
      });
    });
  });
});

test("a line starts at its bar's own stripe and is mostly drawn", () => {
  CROSSING_INPUTS.forEach((name) => {
    const input = BAR_RACE_INPUTS[name];
    getFrames({ from: 12, to: 167, step: 0.5 }).forEach((frame) => {
      const root = getElementFromMarkup(renderBarRace({ frame, input }));
      const bars = getBarInk(root);
      bars.forEach((bar) => {
        const pieces = getLeaderPieces({ root, index: bar.index });
        const [{ points }] = pieces;
        const at = `${name} f${frame} line ${bar.index}`;
        // A line under another one near its start begins after the gap.
        if (points[0].x < bar.right + 0.5) {
          assert.ok(
            isInkAt({ bar, point: { x: bar.right - 0.3, y: points[0].y } }),
            `${at} starts off its stripe`,
          );
        }
        const drawn = pieces.reduce((sum, piece) => {
          return sum + piece.points[1].x - piece.points[0].x;
        }, 0);
        const share = drawn / (CALLOUT_LINE_END - bar.right);
        assert.ok(share > 0.6, `${at}: only ${share} is drawn`);
        if (frame <= 52 || frame >= 116) {
          assert.equal(points[0].x, bar.right, at);
        }
      });
    });
  });
});

test("no line cuts a bar while Period 01 or Period 02 holds", () => {
  Object.entries(BAR_RACE_INPUTS).forEach(([name, input]) => {
    [28, 41, 51, 52, 116, 150].forEach((frame) => {
      const root = getElementFromMarkup(renderBarRace({ frame, input }));
      const bars = getBarInk(root);
      bars.forEach(({ index }) => {
        const { length } = getLeaderPieces({ root, index });
        assert.ok(length > 0, `${name} f${frame}: bar ${index} has no line`);
      });
      _getCutXs(bars).forEach((x) => {
        const runs = getInkRuns({ bars, x });
        bars.forEach(({ left, right, top, bottom }, position) => {
          const stripe = _getTallestStripe({ runs, position });
          assert.ok(
            x <= left || x >= right || Math.abs(stripe - bottom + top) < 1e-6,
            `${name} f${frame} x${x}: bar ${position} shows ${stripe}`,
          );
        });
      });
    });
  });
});

test("the marks in front of the bars stay apart and on the canvas", () => {
  CROSSING_INPUTS.forEach((name) => {
    const input = BAR_RACE_INPUTS[name];
    getFrames({ from: 12, to: 120, step: 0.5 }).forEach((frame) => {
      const root = getElementFromMarkup(renderBarRace({ frame, input }));
      const marks = [...root.querySelectorAll(`[data-bar-glyph="origin"]`)].map(
        getMarkCenter,
      );
      assert.equal(marks.length, input.bars.length, `${name} f${frame}`);
      marks.forEach(({ x, y }, index) => {
        const at = `${name} f${frame} mark ${index}`;
        assert.ok(x > MARK_REACH && x < 76 - MARK_REACH, `${at} at ${x}`);
        marks.slice(index + 1).forEach((other) => {
          const isApart =
            Math.abs(x - other.x) >= 2 * MARK_REACH ||
            Math.abs(y - other.y) >= 2 * MARK_REACH;
          assert.ok(isApart, `${at} touches another`);
        });
      });
    });
  });
});
