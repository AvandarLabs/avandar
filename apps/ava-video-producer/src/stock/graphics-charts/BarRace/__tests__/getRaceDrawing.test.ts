import assert from "node:assert/strict";
import test from "node:test";
import { getRaceDrawing } from "../raceGeometry/getRaceDrawing";
import type { RaceBar } from "../BarRace.types";
import type { BarDrawing } from "../raceGeometry/getRaceDrawing";

/** The least of a bar, and of a line at its bar, that can be followed. */
const LEAST_SHOWN = 3;
const WIDTHS = { leader: 2, tick: 3 } as const;
/** Values that end close together, far apart, and in each other's place. */
const VALUES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [84, 84],
    [84, 85],
    [85, 83],
    [83, 84],
  ],
  [
    [99, 84],
    [81, 73],
    [9, 35],
    [14, 36],
  ],
  [
    [100, 0],
    [0, 100],
    [48, 52],
    [70, 31],
  ],
];

function _getOrders(ranks: readonly number[]): number[][] {
  return ranks.length === 0
    ? [[]]
    : ranks.flatMap((first) => {
        const others = ranks.filter((rank) => {
          return rank !== first;
        });
        return _getOrders(others).map((order) => {
          return [first, ...order];
        });
      });
}

/** The tallest unbroken stripe one bar has along an upright line. */
function _getTallestStripe({
  drawing: { ground },
  x,
}: Readonly<{ drawing: BarDrawing; x: number }>): number {
  const spans = ground
    .filter(({ left, right }) => {
      return left <= x && right >= x;
    })
    .sort((first, second) => {
      return first.top - second.top;
    });
  const joined = spans.reduce<Array<Readonly<{ top: number; bottom: number }>>>(
    (grown, { top, bottom }) => {
      const last = grown.at(-1);
      return last && top <= last.bottom + 1e-6
        ? grown
            .slice(0, -1)
            .concat({ top: last.top, bottom: Math.max(last.bottom, bottom) })
        : grown.concat({ top, bottom });
    },
    [],
  );
  return Math.max(
    0,
    ...joined.map(({ top, bottom }) => {
      return bottom - top;
    }),
  );
}

/** How much of a line is drawn from its bar up to the first gap. */
function _getStartLength({ leader }: Readonly<BarDrawing>): number {
  const gap = leader.findIndex(({ from }, place) => {
    const before = leader[place - 1]?.to;
    return before && Math.hypot(from.x - before.x, from.y - before.y) > 1e-6;
  });
  return leader
    .slice(0, gap < 0 ? leader.length : gap)
    .reduce((sum, { from, to }) => {
      return sum + Math.hypot(to.x - from.x, to.y - from.y);
    }, 0);
}

function _assertCanBeFollowed({
  drawings,
  at,
}: Readonly<{ drawings: readonly BarDrawing[]; at: string }>): void {
  const xs = drawings.flatMap(({ ground }) => {
    return ground.flatMap(({ left, right }) => {
      return [left + 0.001, right - 0.001];
    });
  });
  drawings.forEach((drawing, index) => {
    const { box, leader } = drawing;
    [...new Set(xs)].forEach((x) => {
      const isInBar = x > box.left && x < box.right;
      const stripe = isInBar ? _getTallestStripe({ drawing, x }) : LEAST_SHOWN;
      assert.ok(stripe >= LEAST_SHOWN, `${at} x${x}: ${index} keeps ${stripe}`);
    });
    assert.ok(
      Math.abs(leader[0].from.x - box.right) < 1e-6,
      `${at}: line ${index} starts at ${leader[0].from.x}, not ${box.right}`,
    );
    const start = _getStartLength(drawing);
    assert.ok(start > LEAST_SHOWN, `${at}: line ${index} starts with ${start}`);
  });
}

VALUES.forEach((values) => {
  test(`bars and lines can be followed from every order to every other for ${values.join(" ")}`, () => {
    const orders = _getOrders([0, 1, 2, 3]);
    orders.forEach((from) => {
      orders.forEach((to) => {
        const bars = values.map(([start, end], index): RaceBar => {
          const ranks = { from: from[index], to: to[index] };
          return { label: "Bar", color: "$color.accent", start, end, ...ranks };
        });
        // Rows only meet on the way, and all four at once halfway.
        [0.38, 0.44, 0.48, 0.5, 0.53, 0.56, 0.64].forEach((t) => {
          _assertCanBeFollowed({
            drawings: getRaceDrawing({
              bars,
              progress: { t, enter: 1 },
              widths: WIDTHS,
            }),
            at: `${from} to ${to} at ${t}`,
          });
        });
      });
    });
  });
});
