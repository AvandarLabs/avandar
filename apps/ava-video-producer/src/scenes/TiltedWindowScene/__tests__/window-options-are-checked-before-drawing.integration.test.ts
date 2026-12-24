import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_THEME_IDS,
  drawFrame,
  drawMarkup,
  findText,
  getFitReport,
  getStyle,
  getTextOpacity,
  getWindows,
  makeSource,
  readPlan,
} from "./windowFilm.fixtures";
import { getPicturePoint } from "./windowPlaces.fixtures";
import type { Storyboard } from "../../../storyboard/schema/schema";

const { storyboardSchema } = await import("../../../storyboard/schema/schema");

const STILL = {
  kind: "image",
  src: "avandar/screens/cases-cases-records.png",
} as const;
const COLUMN = {
  label: "Before",
  window: STILL,
  counter: { to: 12, precision: 0, startFrame: 10, endFrame: 40 },
  stat: "Fictional rows",
} as const;

/** A plan of one tilted-window shot with these props, before it is parsed. */
function _makePlan(props: Readonly<Record<string, unknown>>): unknown {
  return {
    version: 1,
    id: "window-options",
    title: "Window options",
    description: "One shot that sets the options under test.",
    sourceNotes: ["Synthetic test fixture"],
    purpose: "standalone",
    fps: 30,
    width: 1920,
    height: 1080,
    delivery: { width: 1920, height: 1080 },
    captions: false,
    shots: [
      {
        id: "shot",
        scene: "tilted-window",
        durationInFrames: 90,
        transitionInFrames: 0,
        props,
      },
    ],
  };
}

function _parse(props: Readonly<Record<string, unknown>>): Storyboard {
  return storyboardSchema.parse(_makePlan(props));
}

function _getMessages(props: Readonly<Record<string, unknown>>): string {
  const parsed = storyboardSchema.safeParse(_makePlan(props));
  return parsed.success ? "" : JSON.stringify(parsed.error.issues);
}

const HEADLINE = { atFrame: 10, lines: ["One line"] };
const PAIR = { layout: "pair", pair: [COLUMN, COLUMN] } as const;

test("a plan accepts every window option", () => {
  assert.equal(
    _getMessages({
      chapter: "Before and after",
      headlines: [{ ...HEADLINE, settled: true, until: 40 }],
      windows: [
        {
          ...STILL,
          aspectRatio: 1.6,
          region: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
          highlight: { x: 0.2, y: 0.2, width: 0.1, height: 0.1, atFrame: 20 },
        },
      ],
    }),
    "",
  );
  assert.equal(
    _getMessages({
      ...PAIR,
      showPairMetrics: false,
      enter: {
        kind: "flip-split",
        atFrame: 1,
        durationInFrames: 21,
        split: { atFrame: 22, durationInFrames: 20 },
        labelsAtFrame: 43,
      },
    }),
    "",
  );
  assert.equal(
    _getMessages({ ...PAIR, enter: { kind: "from-sides", labelsAtFrame: 20 } }),
    "",
  );
  assert.equal(
    _getMessages({ ...PAIR, enter: { kind: "flip-split", ease: "inOut" } }),
    "",
  );
  assert.equal(
    _getMessages({ ...PAIR, enter: { kind: "from-sides", atFrame: -2 } }),
    "",
  );
});

test("a plan refuses window options that contradict each other", () => {
  const rows = [
    {
      message: /a headline must stay until after it arrives/,
      props: { headlines: [{ ...HEADLINE, until: 10 }], windows: [STILL] },
    },
    {
      message: /a headline must be gone when the next one arrives/,
      props: {
        headlines: [
          { ...HEADLINE, until: 31 },
          { ...HEADLINE, atFrame: 30 },
        ],
        windows: [STILL],
      },
    },
    {
      message: /a region must lie inside its picture/,
      props: {
        windows: [
          { ...STILL, region: { x: 0.6, y: 0, width: 0.5, height: 1 } },
        ],
      },
    },
    {
      message: /a highlight must lie inside the part of the picture shown/,
      props: {
        windows: [
          {
            ...STILL,
            region: { x: 0, y: 0, width: 0.5, height: 0.5 },
            highlight: { x: 0.45, y: 0, width: 0.1, height: 0.1, atFrame: 5 },
          },
        ],
      },
    },
    {
      message: /a still either scrolls or shows a region/,
      props: {
        windows: [
          {
            ...STILL,
            region: { x: 0, y: 0, width: 0.5, height: 0.5 },
            scrollSteps: [{ atFrame: 5, offset: 0.1 }],
          },
        ],
      },
    },
    {
      message: /a region must lie inside its picture/,
      props: {
        windows: [STILL],
        secondary: {
          ...STILL,
          atFrame: 20,
          box: { x: 0.5, y: 0.5, width: 0.3, height: 0.3 },
          region: { x: 0, y: 0.9, width: 1, height: 0.2 },
        },
      },
    },
    {
      message: /the split must start after the flip ends/,
      props: {
        ...PAIR,
        enter: {
          kind: "flip-split",
          durationInFrames: 21,
          split: { atFrame: 21 },
        },
      },
    },
    {
      message: /too_small.*atFrame/,
      props: { ...PAIR, enter: { kind: "from-sides", atFrame: -31 } },
    },
    {
      message: /too_small.*atFrame/,
      props: { ...PAIR, enter: { kind: "flip-split", atFrame: -1 } },
    },
  ];
  rows.forEach(({ message, props }) => {
    assert.match(_getMessages(props), message);
  });
  assert.equal(
    _getMessages({
      headlines: [
        { ...HEADLINE, until: 30 },
        { ...HEADLINE, atFrame: 30 },
      ],
      windows: [STILL],
    }),
    "",
    "a headline may leave on the frame the next one arrives",
  );
});

test("a headline that leaves as the next arrives draws like one without an end", () => {
  const draw = (until: number | undefined): string[] => {
    return drawMarkup({
      plan: _parse({
        headlines: [
          { ...HEADLINE, ...(until === undefined ? {} : { until }) },
          { atFrame: 30, lines: ["Another"] },
        ],
        windows: [STILL],
      }),
      frames: [9, 10, 14, 25, 26, 27.5, 28, 29.75, 30, 31, 40],
    });
  };
  assert.deepEqual(draw(30), draw(undefined));
});

test("a settled headline is complete on its frame and absent before it", () => {
  const plan = _parse({
    headlines: [
      {
        atFrame: 10,
        lines: ["One line", "two lines"],
        subtitle: "Cases",
        settled: true,
      },
    ],
    windows: [STILL],
  });
  ["One line", "two lines", "Cases"].forEach((text) => {
    [0, 9, 9.75].forEach((frame) => {
      const root = drawFrame({ plan, frame });
      assert.equal(findText({ root, text }), undefined, `${text} at f${frame}`);
    });
    const root = drawFrame({ plan, frame: 10 });
    assert.equal(getTextOpacity({ root, text }), 1);
    assert.equal(getStyle(findText({ root, text })!).transform, undefined);
  });
});

test("figures of a pair are drawn and checked together, or neither", () => {
  const tooWide = {
    ...COLUMN,
    counter: { ...COLUMN.counter, to: 1e15, unit: "%%%%%%" },
  };
  const [shown, omitted, hidden] = [
    { showPairMetrics: true },
    {},
    { showPairMetrics: false },
  ].map((option) => {
    return _parse({ layout: "pair", pair: [tooWide, COLUMN], ...option });
  });
  const frames = [0, 3, 12, 25, 40, 46, 89];
  assert.deepEqual(
    drawMarkup({ plan: shown, frames }),
    drawMarkup({ plan: omitted, frames }),
  );
  const themeId = "figtree-studio";
  assert.match(
    JSON.stringify(getFitReport({ plan: omitted, themeId })),
    /tilted-window\.pair\.0/,
  );
  assert.doesNotMatch(
    JSON.stringify(getFitReport({ plan: hidden, themeId })),
    /tilted-window\.pair/,
  );
  const [withFigures, withoutFigures] = [omitted, hidden].map((plan) => {
    return drawFrame({ plan, frame: 60, source: makeSource({ themeId }) });
  });
  assert.ok(findText({ root: withFigures, text: "Fictional rows" }));
  assert.equal(
    findText({ root: withoutFigures, text: "Fictional rows" }),
    undefined,
  );
  assert.doesNotMatch(withoutFigures.textContent ?? "", /\d/);
  assert.ok(findText({ root: withoutFigures, text: "Before" }));
});

test("a name of the longest length fits its place in every theme, and is named when it does not", () => {
  const longest = [
    "W".repeat(20),
    "@".repeat(20),
    "Side by side windows",
    "OPENING IN TWO HALVE",
  ];
  longest.forEach((chapter) => {
    const plan = _parse({ chapter, windows: [STILL] });
    BUILT_IN_THEME_IDS.forEach((themeId) => {
      assert.doesNotMatch(
        JSON.stringify(getFitReport({ plan, themeId })),
        /tilted-window\.chapter/,
        `${themeId}: ${chapter}`,
      );
      const root = drawFrame({
        plan,
        frame: 0,
        source: makeSource({ themeId }),
      });
      assert.equal(getTextOpacity({ root, text: chapter }), 1);
    });
  });
  assert.match(
    JSON.stringify(
      getFitReport({
        plan: _parse({ chapter: "Before \u2603", windows: [STILL] }),
        themeId: "figtree-studio",
      }),
    ),
    /tilted-window\.chapter.*props\.chapter/,
  );
  assert.match(
    _getMessages({ chapter: "W".repeat(21), windows: [STILL] }),
    /chapter/,
  );
});

test("an outline runs around exactly the part it names, scrolled or in a region", () => {
  const part = { x: 0.3, y: 0.2, width: 0.2, height: 0.1 };
  [
    {},
    { scrollSteps: [{ atFrame: 5, offset: 0.1 }] },
    { region: { x: 0.25, y: 0.1, width: 0.5, height: 0.3 } },
  ].forEach((shown) => {
    const plan = _parse({
      windows: [{ ...STILL, ...shown, highlight: { ...part, atFrame: 20 } }],
    });
    const [window] = getWindows(drawFrame({ plan, frame: 60 }));
    const picture = getStyle(window.querySelector("img")!);
    const outline = getStyle(window.querySelector("img")!.nextElementSibling!);
    const line = Number.parseFloat(outline.border);
    const read = (style: Readonly<Record<string, string>>): number[] => {
      return ["left", "top", "width", "height"].map((key) => {
        return Number.parseFloat(style[key]);
      });
    };
    const [x, y, across, down] = read(picture);
    const expected = [
      x + part.x * across - line,
      y + part.y * down - line,
      part.width * across + 2 * line,
      part.height * down + 2 * line,
    ];
    read(outline).forEach((value, side) => {
      assert.ok(
        Math.abs(value - expected[side]) < 0.01,
        `${JSON.stringify(shown)}: ${value} for ${expected[side]}`,
      );
    });
  });
});

test("a region fills its window with that part, or shows all of it with contain", () => {
  const region = { x: 0.25, y: 0.1, width: 0.5, height: 0.2 };
  const draw = (fit: "cover" | "contain"): Element => {
    const plan = _parse({ windows: [{ ...STILL, fit, region }] });
    return getWindows(drawFrame({ plan, frame: 60 }))[0];
  };
  const corners = [
    { x: region.x, y: region.y },
    { x: region.x + region.width, y: region.y + region.height },
  ];
  const [cover, contain] = [draw("cover"), draw("contain")].map((window) => {
    return corners.map((at) => {
      return getPicturePoint({ window, at });
    });
  });
  const width = 0.606 * 1920;
  const height = 0.62 * 1080 - 0.035 * 1080;
  assert.ok(cover[0].x <= 0.01 && cover[0].y <= 0.01);
  assert.ok(cover[1].x >= width - 0.01 && cover[1].y >= height - 0.01);
  assert.ok(contain[0].x >= -0.01 && contain[1].x <= width + 0.01);
  assert.ok(contain[0].y >= -0.01 && contain[1].y <= height + 0.01);
  const view = draw("contain").querySelector("img")!.parentElement!;
  const { overflow, height: shown } = getStyle(view);
  assert.equal(overflow, "hidden");
  assert.ok(
    Math.abs(Number.parseFloat(shown) - (contain[1].y - contain[0].y)) < 0.01,
    "nothing of the picture shows around its region",
  );
});
