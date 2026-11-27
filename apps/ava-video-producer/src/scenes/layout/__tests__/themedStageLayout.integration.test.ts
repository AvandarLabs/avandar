/**
 * Verifies counter range sizing, mixed-theme envelopes, pill alignment,
 * stage subcomponent CSS presentation, and preflight geometry lockstep.
 */
import "../../../../scripts/yaml/registerYaml";
import "../../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { BarComparisonScene } =
  await import("../../BarComparisonScene/BarComparisonScene");
const { GraphEdgeLabel } =
  await import("../../GraphScene/GraphEdgeView/GraphEdgeLabel/GraphEdgeLabel");
const { GraphScene } = await import("../../GraphScene/GraphScene");
const { MetricScene } = await import("../../MetricScene/MetricScene");
const { StageTheme } = await import("../../StageTheme/StageTheme");
const { TiltedWindowScene } =
  await import("../../TiltedWindowScene/TiltedWindowScene");
const { GraphLayout } = await import("../GraphLayout");
const { TextLayout } = await import("../TextLayout");
const { parseStoryboard, storyboardSchema } =
  await import("../../../storyboard/schema/schema");
const {
  makeRaceColumnFixture,
  makeStageThemeSource,
  makeStoryboardPlanFixture,
  makeThemeFromSource,
  renderThemedElement,
} = await import("./themedStageTestHelpers");

function _identity(value: number): number {
  return value;
}

test("counter range envelope covers wider proportional intermediate digits", () => {
  const theme = makeThemeFromSource(
    makeStageThemeSource({ fontId: "inter", figures: "normal" }),
  );
  const role = theme.semantic.text.stage.figure;
  const envelope = TextLayout.getCounterRangeEnvelope({
    from: 1111,
    to: 1777,
    fontSize: 100,
    role,
  });
  const startWidth = TextLayout.measureTextWidth({
    text: "1,111",
    fontSize: 100,
    role,
  });
  const endWidth = TextLayout.measureTextWidth({
    text: "1,777",
    fontSize: 100,
    role,
  });
  const middleWidth = TextLayout.measureTextWidth({
    text: "1,444",
    fontSize: 100,
    role,
  });
  assert.ok(envelope.width > Math.max(startWidth, endWidth));
  assert.ok(envelope.width >= middleWidth);
  const fitted = TextLayout.fitMetricContent({
    width: Math.ceil((endWidth + middleWidth) / 2) + 162,
    height: 600,
    label: "Active count",
    from: 1111,
    value: 1777,
    unit: "ms",
    roles: {
      figure: role,
      label: theme.semantic.text.stage.caption,
      unit: theme.semantic.text.stage.sceneBody,
      detail: theme.semantic.text.stage.sceneBody,
    },
  });
  assert.ok(fitted.numberSize < 100);
});

test("counter range matches formatStageMetric on -8.5 and mixed figure+unit", () => {
  const curatedTheme = makeThemeFromSource(
    makeStageThemeSource({ fontId: "inter", figures: "normal" }),
  );
  const classicTheme = StageTheme.getClassicStageTheme();
  const negativeHalf = TextLayout.getCounterRangeEnvelope({
    from: -8.5,
    to: -8.5,
    precision: 0,
    fontSize: 80,
    role: curatedTheme.semantic.text.stage.figure,
  });
  assert.equal(negativeHalf.widestText, "-9");
  const mixed = TextLayout.getCounterRangeEnvelope({
    from: 10,
    to: 99,
    fontSize: 80,
    role: classicTheme.semantic.text.stage.figure,
    unit: "ms",
    unitSize: 40,
    unitRole: curatedTheme.semantic.text.stage.sceneBody,
  });
  const expectedUnitWidth = TextLayout.measureTextWidth({
    text: "ms",
    fontSize: 40,
    role: curatedTheme.semantic.text.stage.sceneBody,
    defaultLineHeight: 1.2,
  });
  assert.equal(mixed.unitWidth, expectedUnitWidth);
});

test("cap-centered pills use capHeight/2 and descenders use ink-centered offset", () => {
  const theme = makeThemeFromSource(
    makeStageThemeSource({ fontId: "figtreeStudio" }),
  );
  const role = theme.semantic.text.stage.sceneBody;
  const capRun = TextLayout.measureTextRun({ text: "API", fontSize: 20, role });
  const descenderRun = TextLayout.measureTextRun({
    text: "gyp",
    fontSize: 20,
    role,
  });
  assert.ok(capRun && descenderRun && descenderRun.inkBounds);
  assert.equal(
    TextLayout.getBaselineOffset({ run: capRun, mode: "cap-centered" }),
    capRun.capHeight / 2,
  );
  const inkOffset = TextLayout.getBaselineOffset({
    run: descenderRun,
    mode: "ink-centered",
  });
  assert.equal(
    inkOffset,
    -(descenderRun.inkBounds.yMin + descenderRun.inkBounds.yMax) / 2,
  );
  assert.ok(inkOffset < descenderRun.capHeight / 2);
  const pill = renderToStaticMarkup(
    createElement(
      "svg",
      null,
      createElement(GraphEdgeLabel, {
        tokens: theme.semantic,
        scales: { stroke: _identity, corner: _identity, wash: _identity },
        scene: theme.semantic.color.scene,
        edge: { id: "e1", from: "a", to: "b", label: "API" },
        fontSizes: theme.mantine.fontSizes,
        start: { x: 0, y: 0 },
        end: { x: 200, y: 0 },
        labelWidth: 80,
      }),
    ),
  );
  assert.ok(pill.includes("Avandar Grove"));
  assert.ok(!pill.includes('dominant-baseline="central"'));
});

test("classic roles preserve exact classic CSS markup and graph geometry", () => {
  const classicTheme = StageTheme.getClassicStageTheme();
  const classicCss = StageTheme.getStageTextStyle({
    role: classicTheme.semantic.text.stage.caption,
  });
  assert.equal(classicCss.fontKerning, undefined);
  assert.equal(classicCss.fontFeatureSettings, undefined);
  const curatedTheme = makeThemeFromSource(
    makeStageThemeSource({ fontId: "figtreeStudio" }),
  );
  const curatedCss = StageTheme.getStageTextStyle({
    role: curatedTheme.semantic.text.stage.caption,
  });
  assert.equal(curatedCss.fontFamily, "'Avandar Grove'");
  assert.equal(curatedCss.fontKerning, "none");
  assert.equal(curatedCss.fontVariantLigatures, "none");
  const bounds = { x: 0, y: 0, width: 1200, height: 600 };
  const node = { id: "n", label: "Node", x: 0.5, y: 0.5 };
  assert.deepEqual(
    GraphLayout.graphNodeRect({ node, bounds }),
    GraphLayout.graphNodeRect({
      node,
      bounds,
      roles: { label: classicTheme.semantic.text.stage.cardTitle },
    }),
  );
  assert.equal(
    storyboardSchema.safeParse(makeStoryboardPlanFixture({ narration: [] }))
      .success,
    true,
  );
});

test("preflight validates tilted-window headlines at HEADLINE_BOX width", () => {
  const theme = makeThemeFromSource(makeStageThemeSource({ fontId: "inter" }));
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
      theme,
    });
  }, /win-1:/);
});

test("preflight validates themed stock shot headings in addition to stock input", () => {
  const theme = makeThemeFromSource(makeStageThemeSource({ fontId: "inter" }));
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
      theme,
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
      theme,
    });
  }, /stock-1:/);
});

test("RaceCounter and BarRowValue honor curated normal figures without forced tabular-nums", () => {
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
  const raceMarkup = renderThemedElement({
    source,
    children: createElement(TiltedWindowScene, {
      frame: 30,
      layout: "pair",
      badge: "COMPARE",
      footnote: "Measured locally",
      pair: [
        makeRaceColumnFixture("Left", 10),
        makeRaceColumnFixture("Right", 20),
      ],
    }),
  });
  assert.ok(raceMarkup.includes("font-variant-numeric:normal"));
  assert.ok(!raceMarkup.includes("font-variant-numeric:tabular-nums"));
});

test("stage subcomponents apply StageTheme presentation on curated themes", () => {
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
