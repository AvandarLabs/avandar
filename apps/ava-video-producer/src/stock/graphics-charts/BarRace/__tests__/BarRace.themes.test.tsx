import assert from "node:assert/strict";
import test from "node:test";
import {
  makeStockTextExtremes,
  STOCK_THEME_EXTREMES,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getBarInk, getLeaderPieces } from "./barRaceInk";
import {
  BAR_RACE_INPUTS,
  CALLOUT_LEFT,
  getCalloutTexts,
  getDrawnTexts,
  getElementFromMarkup,
  getFrames,
  renderBarRace,
} from "./barRaceMarkup";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";

const CLIP_END = 180;
const READING_HOLD = 12;
const CANVAS_RIGHT = 960;
/** Every step of the default look, and the turning points of the others. */
const CALLOUT_FRAMES = {
  classic: getFrames({ from: 12, to: 167, step: 1 }),
  other: [12, 14, 20, 28, 41, 51, 59, 66, 75, 84, 90, 98, 110, 140, 149],
} as const;

function _makeSemanticExtreme({
  name,
  ...semantic
}: Readonly<{ name: string } & Record<string, unknown>>): StockThemeExtreme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic } } }],
  };
}

const ANTICIPATING = [0.25, -1, 0.75, 2];
const THEMES: readonly StockThemeExtreme[] = [
  ...["classic", "avandar", "figtree-studio", "inter-studio"].map((themeId) => {
    return { name: themeId, themeId, patches: [] };
  }),
  ...STOCK_THEME_EXTREMES,
  ...makeStockTextExtremes({
    fontSizeSteps: ["5xl", "3xl"],
    textRoles: ["code", "body", "choice"],
  }),
  {
    name: "names-and-values-at-40",
    themeId: "classic",
    patches: [{ fontSizes: { "5xl": "40px", "3xl": "40px" } }],
  },
  {
    name: "names-and-values-at-96",
    themeId: "classic",
    patches: [{ fontSizes: { "5xl": "96px", "3xl": "96px" } }],
  },
  _makeSemanticExtreme({
    name: "tracked-names",
    text: { graphic: { body: { letterSpacing: 0.3 } } },
  }),
  ...["travel", "entrance", "depart"].map((step) => {
    return _makeSemanticExtreme({
      name: `anticipating-${step}`,
      motion: { [step]: { easing: ANTICIPATING } },
    });
  }),
  _makeSemanticExtreme({
    name: "anticipating-reveal",
    motion: { reveal: { easing: ANTICIPATING, duration: 60 } },
  }),
  _makeSemanticExtreme({
    name: "reversing-reveal",
    motion: { reveal: { easing: [0.25, 2, 0.75, -1] } },
  }),
  _makeSemanticExtreme({
    name: "heaviest-lines",
    stroke: { default: 12, scale: 3 },
  }),
  _makeSemanticExtreme({
    name: "slow-with-long-fade",
    motion: { tempo: 0.8, loopFade: { graphic: 30 } },
  }),
  // Slower than the token allows, which a patch can still ask for.
  _makeSemanticExtreme({
    name: "slowest-with-long-fade",
    motion: { tempo: 0.5, loopFade: { graphic: 30 } },
  }),
];

/** The frame the loop starts to fade out on under one theme. */
function _getFadeStart({ patches }: StockThemeExtreme): number {
  const fade = JSON.stringify(patches).match(/"graphic":(\d+)/u);
  return CLIP_END - Number(fade?.[1] ?? 12);
}

/** One theme's own way to draw the default race. */
type ThemeStage = Readonly<{
  extreme: StockThemeExtreme;
  /** The last frame of the race, which leaves a hold before the loop fades. */
  settledAt: number;
  getMarkup: (frame: number) => string;
  /** Every bar's painted length as a value, and the top of its row. */
  getPoses: (frame: number) => Array<Readonly<{ value: number; top: number }>>;
}>;

function _makeStage(extreme: StockThemeExtreme): ThemeStage {
  const getMarkup = (frame: number): string => {
    return renderBarRace({ frame, extreme });
  };
  return {
    extreme,
    settledAt: _getFadeStart(extreme) - READING_HOLD,
    getMarkup,
    getPoses: (frame) => {
      return getBarInk(getElementFromMarkup(getMarkup(frame))).map(
        ({ left, right, top }) => {
          return { value: (right - left) / 6, top };
        },
      );
    },
  };
}

function _assertRunsStraight({
  track,
  from,
  to,
}: Readonly<{ track: readonly number[]; from: number; to: number }>): void {
  assert.ok(Math.abs(track[0] - from) < 1e-6, `starts at ${track[0]}`);
  assert.ok(
    Math.abs((track.at(-1) ?? 0) - to) < 1e-6,
    `ends at ${track.at(-1)}`,
  );
  const direction = Math.sign(to - from);
  track.slice(1).forEach((at, index) => {
    const headway = (at - track[index]) * direction;
    assert.ok(headway >= -1e-9, `runs back from ${track[index]} to ${at}`);
    assert.ok((to - at) * direction >= -1e-9, `${at} is past ${to}`);
  });
}

/** Every bar's way from one period to the other, on quarter frames. */
function _assertRaceRunsForward({
  extreme,
  settledAt,
  getPoses,
}: ThemeStage): void {
  // Only a theme's motion can change the way between two of these frames.
  const isMoved = JSON.stringify(extreme.patches).includes(`"motion"`);
  const step = isMoved || extreme.name === "classic" ? 0.25 : 4;
  const poses = getFrames({ from: 52, to: settledAt, step }).map(getPoses);
  BAR_RACE_INPUTS.default.bars.forEach((bar, index) => {
    _assertRunsStraight({
      track: poses.map((pose) => {
        return pose[index].value;
      }),
      from: bar.start,
      to: bar.end,
    });
    _assertRunsStraight({
      track: poses.map((pose) => {
        return pose[index].top;
      }),
      from: 175 + bar.from * 77,
      to: 175 + bar.to * 77,
    });
  });
}

/** The names and values of one frame, each clear of the next one. */
function _assertCalloutsAreClear({
  markup,
  names,
}: Readonly<{ markup: string; names: readonly string[] }>): void {
  const texts = getCalloutTexts(markup);
  const words = texts.map(({ text }) => {
    return /^\d+$/u.test(text) ? "value" : text;
  });
  assert.deepEqual(
    words,
    names.flatMap((name) => {
      return [name, "value"];
    }),
  );
  texts.forEach(({ text, right }) => {
    assert.ok(right <= CANVAS_RIGHT, `${text} ends at ${right}`);
  });
  texts.slice(1).forEach(({ text, top }, line) => {
    const { bottom } = texts[line];
    assert.ok(top >= bottom, `${text} at ${top} is under ${bottom}`);
  });
}

/** The column of text stays free of bars and of the lines that lead to it. */
function _assertInkStopsBeforeCallouts(root: Element): void {
  const barEnds = getBarInk(root).map(({ right }) => {
    return right;
  });
  const lineEnds = [...root.querySelectorAll("[data-bar-leader]")].flatMap(
    (_, index) => {
      return getLeaderPieces({ root, index }).flatMap(({ points, width }) => {
        return points.map(({ x }) => {
          return x + width / 2;
        });
      });
    },
  );
  const last = Math.max(...barEnds, ...lineEnds);
  assert.ok(last < CALLOUT_LEFT - 10, `ink reaches ${last}`);
}

THEMES.forEach((extreme) => {
  test(`the race runs forward and comes to rest in time under ${extreme.name}`, () => {
    const stage = _makeStage(extreme);
    const { settledAt, getMarkup, getPoses } = stage;
    // Nothing shows before its cue, and all of it does on the cue.
    assert.equal(getPoses(11.75).length, 0);
    assert.equal(getPoses(12).length, 4);
    _assertRaceRunsForward(stage);
    // The race answers its cue at once, and either period can be read.
    assert.notDeepEqual(getPoses(53), getPoses(52));
    const [first, second] = [getMarkup(40), getMarkup(settledAt)];
    getFrames({ from: 40, to: 52, step: 2 }).forEach((frame) => {
      assert.equal(getMarkup(frame), first, `f${frame} of Period 01`);
    });
    getFrames({ from: settledAt, to: settledAt + READING_HOLD - 1 }).forEach(
      (frame) => {
        assert.equal(getMarkup(frame), second, `f${frame} of Period 02`);
      },
    );
  });

  (["default", "reversing"] as const).forEach((name) => {
    test(`names and values of ${name} stand clear of everything under ${extreme.name}`, () => {
      const input = BAR_RACE_INPUTS[name];
      const names = [...input.bars]
        .sort((first, second) => {
          return first.to - second.to;
        })
        .map(({ label }) => {
          return label;
        });
      const frames =
        extreme.name === "classic"
          ? CALLOUT_FRAMES.classic
          : CALLOUT_FRAMES.other;
      frames.forEach((frame) => {
        const markup = renderBarRace({ frame, input, extreme });
        assert.doesNotMatch(markup, /NaN|Infinity|undefined/u, `f${frame}`);
        _assertCalloutsAreClear({ markup, names });
        _assertInkStopsBeforeCallouts(getElementFromMarkup(markup));
      });
    });
  });
});

test("callouts are clear even with the room that other fonts may need", () => {
  // Any classic font stays between 1 over and 0.3 under its baseline.
  const rooms = getDrawnTexts(renderBarRace({ frame: 150 })).filter(
    ({ left, top }) => {
      return left === CALLOUT_LEFT && top < 500;
    },
  );
  assert.equal(rooms.length, 8);
  rooms.slice(1).forEach(({ text, top }, line) => {
    assert.ok(top >= rooms[line].bottom, `${text} at ${top}`);
  });
});

test("type keeps the theme's own size wherever it fits", () => {
  const getSizes = (sizes: Readonly<Record<string, string>>): number[] => {
    const markup = renderBarRace({
      frame: 41,
      extreme: {
        name: "sized",
        themeId: "classic",
        patches: [{ fontSizes: sizes }],
      },
    });
    const callout = getElementFromMarkup(markup).querySelector(
      `[data-bar-callout="0"]`,
    );
    return [...(callout?.querySelectorAll("text") ?? [])].map((text) => {
      return Number(text.getAttribute("font-size"));
    });
  };
  assert.deepEqual(getSizes({}), [23, 21]);
  assert.deepEqual(getSizes({ "5xl": "36px" }), [36, 21]);
  assert.deepEqual(getSizes({ "5xl": "40px", "3xl": "40px" }), [40, 40]);
  const [name, value] = getSizes({ "5xl": "96px", "3xl": "96px" });
  assert.ok(name > 23 && name < 96, `name at ${name}`);
  assert.ok(value > 21 && value < 96, `value at ${value}`);
});

test("a theme without tempo and stagger still draws the race", () => {
  const extreme = _makeSemanticExtreme({
    name: "standing-still",
    motion: { tempo: 0, staggerScale: 0 },
  });
  getFrames({ from: 0, to: 179 }).forEach((frame) => {
    const markup = renderBarRace({ frame, extreme });
    assert.doesNotMatch(markup, /NaN|Infinity/u, `f${frame}`);
  });
});
