/**
 * Verifies counter range sizing, mixed-theme envelopes, baseline alignment,
 * and Classic parity across stage layout primitives.
 */
import "../../../../scripts/yaml/registerYaml";
import "../../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { GraphEdgeLabel } =
  await import("../../GraphScene/GraphEdgeView/GraphEdgeLabel/GraphEdgeLabel");
const { StageTheme } = await import("../../StageTheme/StageTheme");
const { GraphLayout } = await import("../GraphLayout");
const { TextLayout } = await import("../TextLayout");
const { makeStageThemeSource, makeThemeFromSource } =
  await import("./themedStageTestHelpers");

const INTER_NORMAL_THEME = makeThemeFromSource(
  makeStageThemeSource({ fontId: "inter", figures: "normal" }),
);
const FIGTREE_THEME = makeThemeFromSource(
  makeStageThemeSource({ fontId: "figtreeStudio" }),
);

function _identity(value: number): number {
  return value;
}

test("counter range envelope covers wider proportional intermediate digits", () => {
  const role = INTER_NORMAL_THEME.semantic.text.stage.figure;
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
      label: INTER_NORMAL_THEME.semantic.text.stage.caption,
      unit: INTER_NORMAL_THEME.semantic.text.stage.sceneBody,
      detail: INTER_NORMAL_THEME.semantic.text.stage.sceneBody,
    },
  });
  assert.ok(fitted.numberSize < 100);
});

test("counter range envelope covers signed decimal precision across zero", () => {
  const role = INTER_NORMAL_THEME.semantic.text.stage.figure;
  const signed = TextLayout.getCounterRangeEnvelope({
    from: -11.11,
    to: 17.77,
    precision: 2,
    fontSize: 80,
    role,
  });
  const widestIntermediate = TextLayout.measureTextWidth({
    text: "-10.44",
    fontSize: 80,
    role,
  });
  assert.ok(signed.width >= widestIntermediate);
});

test("counter range matches formatStageMetric rounding on negative half-steps", () => {
  const negativeHalf = TextLayout.getCounterRangeEnvelope({
    from: -8.5,
    to: -8.5,
    precision: 0,
    fontSize: 80,
    role: INTER_NORMAL_THEME.semantic.text.stage.figure,
  });
  assert.equal(negativeHalf.widestText, "-9");
});

test("counter range measures curated unitRole when figure role is Classic", () => {
  const classicTheme = StageTheme.getClassicStageTheme();
  const unitRole = INTER_NORMAL_THEME.semantic.text.stage.sceneBody;
  const mixed = TextLayout.getCounterRangeEnvelope({
    from: 10,
    to: 99,
    fontSize: 80,
    role: classicTheme.semantic.text.stage.figure,
    unit: "ms",
    unitSize: 40,
    unitRole,
  });
  const expectedUnitWidth = TextLayout.measureTextWidth({
    text: "ms",
    fontSize: 40,
    role: unitRole,
    defaultLineHeight: 1.2,
  });
  assert.equal(mixed.unitWidth, expectedUnitWidth);
});

test("cap-centered pills use capHeight/2 for baseline offset", () => {
  const role = FIGTREE_THEME.semantic.text.stage.sceneBody;
  const capRun = TextLayout.measureTextRun({ text: "API", fontSize: 20, role });
  assert.ok(capRun);
  assert.equal(
    TextLayout.getBaselineOffset({ run: capRun, mode: "cap-centered" }),
    capRun.capHeight / 2,
  );
});

test("descender-inclusive text uses ink-centered baseline offset", () => {
  const role = FIGTREE_THEME.semantic.text.stage.sceneBody;
  const descenderRun = TextLayout.measureTextRun({
    text: "gyp",
    fontSize: 20,
    role,
  });
  assert.ok(descenderRun && descenderRun.inkBounds);
  const inkOffset = TextLayout.getBaselineOffset({
    run: descenderRun,
    mode: "ink-centered",
  });
  assert.equal(
    inkOffset,
    -(descenderRun.inkBounds.yMin + descenderRun.inkBounds.yMax) / 2,
  );
  assert.ok(inkOffset < descenderRun.capHeight / 2);
});

test("GraphEdgeLabel renders curated cap-centered SVG without central baseline", () => {
  const pill = renderToStaticMarkup(
    createElement(
      "svg",
      null,
      createElement(GraphEdgeLabel, {
        tokens: FIGTREE_THEME.semantic,
        scales: { stroke: _identity, corner: _identity, wash: _identity },
        scene: FIGTREE_THEME.semantic.color.scene,
        edge: { id: "e1", from: "a", to: "b", label: "API" },
        fontSizes: FIGTREE_THEME.mantine.fontSizes,
        start: { x: 0, y: 0 },
        end: { x: 200, y: 0 },
        labelWidth: 80,
      }),
    ),
  );
  assert.ok(pill.includes("Avandar Grove"));
  assert.ok(!pill.includes('dominant-baseline="central"'));
});

test("StageTheme omits shaping overrides on Classic and emits them on curated roles", () => {
  const classicTheme = StageTheme.getClassicStageTheme();
  const classicCss = StageTheme.getStageTextStyle({
    role: classicTheme.semantic.text.stage.caption,
  });
  assert.equal(classicCss.fontKerning, undefined);
  assert.equal(classicCss.fontFeatureSettings, undefined);
  const curatedCss = StageTheme.getStageTextStyle({
    role: FIGTREE_THEME.semantic.text.stage.caption,
  });
  assert.equal(curatedCss.fontFamily, "'Avandar Grove'");
  assert.equal(curatedCss.fontKerning, "none");
  assert.equal(curatedCss.fontVariantLigatures, "none");
});

test("GraphLayout.graphNodeRect matches theme-omitted Classic geometry", () => {
  const classicTheme = StageTheme.getClassicStageTheme();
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
});
