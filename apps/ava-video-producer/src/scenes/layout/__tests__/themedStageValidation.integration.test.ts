/**
 * Verifies themed storyboard preflight checks, heroFigure line-height parity,
 * curated normal figure rendering, and stage subcomponent CSS presentation.
 */
import "../../../../scripts/yaml/registerYaml";
import "../../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";

const { BarComparisonScene } =
  await import("../../BarComparisonScene/BarComparisonScene");
const { GraphScene } = await import("../../GraphScene/GraphScene");
const { MetricScene } = await import("../../MetricScene/MetricScene");
const { TiltedWindowScene } =
  await import("../../TiltedWindowScene/TiltedWindowScene");
const { parseStoryboard, storyboardSchema } =
  await import("../../../storyboard/schema/schema");
const {
  getCounterFontSizeFromMarkup,
  makeRaceColumnFixture,
  makeStageThemeSource,
  makeStoryboardPlanFixture,
  makeThemeFromSource,
  renderThemedElement,
} = await import("./themedStageTestHelpers");

const INTER_THEME = makeThemeFromSource(
  makeStageThemeSource({ fontId: "inter" }),
);

test("standalone storyboardSchema accepts Classic plans without a theme", () => {
  assert.equal(
    storyboardSchema.safeParse(makeStoryboardPlanFixture({ narration: [] }))
      .success,
    true,
  );
});

test("preflight rejects tilted-window headlines wider than HEADLINE_BOX", () => {
  const shot = {
    id: "win-1",
    scene: "tilted-window",
    durationInFrames: 90,
    transitionInFrames: 0,
    props: {
      windows: [{ kind: "image", src: "media/example.png" }],
      headlines: [
        { atFrame: 0, lines: ["SupercalifragilisticexpialidociousToken"] },
      ],
    },
  };
  assert.throws(() => {
    return parseStoryboard({
      input: makeStoryboardPlanFixture({ shots: [shot], narration: [] }),
      theme: INTER_THEME,
    });
  }, /win-1:/);
});

test("preflight accepts fitting stock shot headings and rejects overflowing ones", () => {
  const base = {
    id: "stock-1",
    scene: "stock",
    durationInFrames: 90,
    transitionInFrames: 0,
  };
  assert.ok(
    parseStoryboard({
      input: makeStoryboardPlanFixture({
        shots: [
          { ...base, props: { preset: "word-reveal", title: "Overview" } },
        ],
        narration: [],
      }),
      theme: INTER_THEME,
    }),
  );
  assert.throws(() => {
    return parseStoryboard({
      input: makeStoryboardPlanFixture({
        shots: [
          { ...base, props: { preset: "word-reveal", title: "W".repeat(70) } },
        ],
        narration: [],
      }),
      theme: INTER_THEME,
    });
  }, /stock-1:/);
});

test("BarComparison preflight rejects tight heroFigure lineHeight on multiline hero copy", () => {
  const tightTheme = makeThemeFromSource(
    makeStageThemeSource({ fontId: "inter", heroLineHeight: 1 }),
  );
  const barShot = {
    id: "bar-1",
    scene: "bar-comparison",
    durationInFrames: 90,
    transitionInFrames: 0,
    props: {
      panels: [
        {
          value: 12345,
          unit: " ms avg",
          rows: [{ label: "Alpha", value: 42 }],
        },
      ],
    },
  };
  assert.throws(() => {
    return parseStoryboard({
      input: makeStoryboardPlanFixture({ shots: [barShot], narration: [] }),
      theme: tightTheme,
    });
  }, /bar-1:/);
});

test("BarPanel reserves taller authored heroFigure lineHeight instead of overriding to 1.22", () => {
  const tallSource = makeStageThemeSource({
    fontId: "inter",
    heroLineHeight: 1.6,
  });
  const markup = renderThemedElement({
    source: tallSource,
    children: createElement(BarComparisonScene, {
      frame: 30,
      height: 820,
      panels: [{ value: 42, rows: [{ label: "Alpha", value: 42 }] }],
    }),
  });
  assert.ok(markup.includes("line-height:1.6"));
  assert.ok(!markup.includes("font-size:150px"));
});

test("BarRowValue honors curated normal figures without forced tabular-nums", () => {
  const source = makeStageThemeSource({ fontId: "inter", figures: "normal" });
  const barMarkup = renderThemedElement({
    source,
    children: createElement(BarComparisonScene, {
      frame: 30,
      panels: [{ value: 42, rows: [{ label: "Alpha", value: 42 }] }],
    }),
  });
  assert.ok(barMarkup.includes("font-variant-numeric:normal"));
  assert.ok(!barMarkup.includes("font-variant-numeric:tabular-nums"));
});

test("RaceCounter honors curated normal figures without forced tabular-nums", () => {
  const source = makeStageThemeSource({ fontId: "inter", figures: "normal" });
  const raceMarkup = renderThemedElement({
    source,
    children: createElement(TiltedWindowScene, {
      frame: 30,
      layout: "pair",
      badge: "COMPARE",
      footnote: "Measured locally",
      pair: [
        makeRaceColumnFixture({ label: "Left", to: 10 }),
        makeRaceColumnFixture({ label: "Right", to: 20 }),
      ],
    }),
  });
  assert.ok(raceMarkup.includes("font-variant-numeric:normal"));
  assert.ok(!raceMarkup.includes("font-variant-numeric:tabular-nums"));
});

test("RaceCounter draws a counter no size fits at its smallest size on curated themes", () => {
  const markup = renderThemedElement({
    source: makeStageThemeSource({ fontId: "inter" }),
    children: createElement(TiltedWindowScene, {
      frame: 30,
      height: 1000,
      layout: "pair",
      pair: [
        {
          ...makeRaceColumnFixture({ label: "Left", to: 1e20 }),
          counter: {
            from: 0,
            to: 1e20,
            precision: 3,
            startFrame: 0,
            endFrame: 30,
          },
        },
        makeRaceColumnFixture({ label: "Right", to: 20 }),
      ],
    }),
  });
  // A 1000 px scene targets 100 px; the smallest size is max(24, 100 / 2).
  assert.equal(
    getCounterFontSizeFromMarkup({
      markup,
      counterText: "100,000,000,000,000,000,000.000",
    }),
    50,
  );
});

test("MetricScene unit and detail emit StageTheme presentation on curated themes", () => {
  const source = makeStageThemeSource({ fontId: "figtreeStudio" });
  const metricMarkup = renderThemedElement({
    source,
    children: createElement(MetricScene, {
      frame: 30,
      label: "Throughput",
      value: 120,
      unit: "ops/s",
      detail: "Sustained steady state",
    }),
  });
  assert.ok(metricMarkup.includes("ops/s"));
  assert.ok(metricMarkup.includes("Sustained steady state"));
  assert.ok((metricMarkup.match(/font-kerning:none/g) ?? []).length >= 4);
});

test("GraphNodeItems emits StageTheme presentation on curated themes", () => {
  const source = makeStageThemeSource({ fontId: "figtreeStudio" });
  const graphMarkup = renderThemedElement({
    source,
    children: createElement(GraphScene, {
      frame: 30,
      nodes: [{ id: "a", label: "Node A", items: ["Item 1"], x: 0.5, y: 0.5 }],
      edges: [],
    }),
  });
  assert.ok(graphMarkup.includes("Item 1"));
  assert.ok((graphMarkup.match(/font-kerning:none/g) ?? []).length >= 3);
});
