import assert from "node:assert/strict";
import test from "node:test";
import { getBarInk, getInkRuns, getTallestStripe } from "./barRaceInk";
import {
  BAR_RACE_INPUTS,
  getElementFromMarkup,
  getFrames,
  renderBarRace,
} from "./barRaceMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { BarInk, InkRun } from "./barRaceInk";

/** The least stripe a bar can be followed by. */
const LEAST_STRIPE = 3;

const THEMES: readonly StockThemeExtreme[] = [
  { name: "classic", themeId: "classic", patches: [] },
  {
    name: "heaviest-lines",
    themeId: "classic",
    patches: [
      { other: { video: { semantic: { stroke: { default: 12, scale: 3 } } } } },
    ],
  },
];

/** Every upright line on which the ground of any bar can change, and more. */
function _getCutXs(bars: readonly BarInk[]): number[] {
  const corners = bars.flatMap(({ left, right, shown, hidden }) => {
    return [...shown, ...hidden]
      .flat()
      .map(({ x }) => {
        return x;
      })
      .concat(left, right);
  });
  const [first, last] = [Math.min(...corners), Math.max(...corners)];
  return [
    ...[...new Set(corners)].flatMap((x) => {
      return [x - 0.01, x + 0.01];
    }),
    ...getFrames({ from: first + 0.13, to: last, step: 4 }),
  ];
}

/** Bars whose rows all run through one height are painted in input order. */
function _assertSharedByIndex({
  bars,
  runs,
  at,
}: Readonly<{
  bars: readonly BarInk[];
  runs: readonly InkRun[];
  at: string;
}>): void {
  const edges = bars
    .flatMap(({ top, bottom }) => {
      return [top, bottom];
    })
    .sort((first, second) => {
      return first - second;
    });
  edges.slice(1).forEach((bottom, row) => {
    const order = runs
      .filter((run) => {
        const middle = (run.top + run.bottom) / 2;
        return middle > edges[row] && middle < bottom;
      })
      .flatMap(({ owners }) => {
        return owners;
      });
    assert.deepEqual(
      order,
      [...order].sort((first, second) => {
        return first - second;
      }),
      `${at}: ${order} from ${edges[row]} to ${bottom}`,
    );
  });
}

function _assertBarsKeepTheirGround({
  bars,
  at,
}: Readonly<{ bars: readonly BarInk[]; at: string }>): void {
  _getCutXs(bars).forEach((x) => {
    const runs = getInkRuns({ bars, x });
    runs.forEach(({ owners, top }) => {
      assert.ok(owners.length < 2, `${at} x${x} y${top}: ${owners} overlap`);
    });
    bars.forEach(({ left, right }, position) => {
      const stripe = getTallestStripe({ runs, position });
      assert.ok(
        x <= left || x >= right || stripe >= LEAST_STRIPE,
        `${at} x${x.toFixed(2)}: bar ${position} keeps ${stripe}`,
      );
    });
  });
  // Next to the origin every bar is still there to share with.
  const runs = getInkRuns({ bars, x: 76.4 });
  _assertSharedByIndex({ bars, runs, at });
}

THEMES.forEach((extreme) => {
  Object.entries(BAR_RACE_INPUTS).forEach(([name, input]) => {
    test(`each bar of ${name} keeps a stripe of its own under ${extreme.name}`, () => {
      [
        ...getFrames({ from: 52, to: 116, step: 1 }),
        ...getFrames({ from: 76.25, to: 91.75, step: 0.25 }),
      ].forEach((frame) => {
        const markup = renderBarRace({ frame, input, extreme });
        const bars = getBarInk(getElementFromMarkup(markup));
        _assertBarsKeepTheirGround({ bars, at: `${name} f${frame}` });
      });
    });
  });
});
