import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getMetricCountFromFrame } from "../graphics-charts/MetricCounter/getMetricCountFromFrame";
import { getRaceProgressFromFrame } from "../graphics-charts/BarRace/getRaceProgressFromFrame";
import { makeVideoShapeScalesFromSemanticTokens } from "../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMetricCounterValueSlot } from "../presets/MetricCounter/getMetricCounterTextSlots";
import { getBarRaceRowSlots } from "../presets/BarRace/getBarRaceTextSlots";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import {
  getChartSource,
  renderChart,
  getChartReport,
} from "./chartSlots.fixtures";

function _classicOvershootSource(codeSize?: string) {
  return getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({
      snapshot: undefined,
      overrideIds: [],
    }),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  reveal: { easing: [0.3, 2, 0.6, 2] },
                  travel: { easing: [0.3, 2, 0.6, 2] },
                },
                ...(codeSize
                  ? { text: { graphic: { code: { size: codeSize } } } }
                  : {}),
              },
            },
          },
        },
      ],
    },
  });
}

test("classic metric overshoot paints the original animated value after frozen target validation", () => {
  const source = _classicOvershootSource();
  const input = {
    ...stockContracts["metric-counter"].defaultInput,
    value: 999999,
    unit: "WW",
  };
  assert.deepEqual(
    parseStockInput({ preset: "metric-counter", rawInput: input }),
    input,
  );
  const report = getChartReport("metric-counter", input, source);
  assert.ok(report.ok);
  assert.equal(report.layouts.value.width, 573);
  const markup = renderChart("metric-counter", input, source, 40);
  const value = markup.match(/<text\b[^>]*>1,287,077WW<\/text>/)?.[0];
  assert.ok(value);
  assert.match(value, /x="165" y="301"/);
  assert.match(value, /font-size="103"/);
  assert.doesNotMatch(value, /aria-label|data-text-slot/);
  assert.throws(() => {
    return renderChart("metric-counter", { ...input, unit: "WWWW" }, source, 0);
  }, /unit|word-overflow/);
});

test("classic bar values keep unbudgeted raw paint under large code roles and overshoot", () => {
  const source = _classicOvershootSource("200");
  const input = {
    ...stockContracts["bar-race"].defaultInput,
    bars: [
      {
        ...stockContracts["bar-race"].defaultInput.bars[0],
        start: 100,
        end: 100,
        from: 0,
        to: 0,
      },
    ],
    showLegend: false,
  };
  assert.deepEqual(
    parseStockInput({ preset: "bar-race", rawInput: input }),
    input,
  );
  assert.ok(getChartReport("bar-race", input, source).ok);
  const markup = renderChart("bar-race", input, source, 24);
  const value = markup.match(
    /<text\b[^>]*font-size="200"[^>]*>\d+<\/text>/,
  )?.[0];
  assert.ok(value);
  assert.ok(Number(value.replace(/<[^>]+>/g, "")) > 100);
  assert.doesNotMatch(value, /aria-label|data-text-slot/);
});

function _textMarkup(markup: string, slotId: string): string {
  const element = [
    ...markup.matchAll(
      /<text\b[^>]*data-text-slot="([^"]+)"[^>]*>.*?<\/text>/g,
    ),
  ].find((match) => {
    return match[1] === slotId;
  });
  assert.ok(element, slotId);
  return element[0];
}
test("metric frames share complete formatter units source glyphs and fixed envelope", () => {
  const source = getChartSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const input = {
    ...stockContracts["metric-counter"].defaultInput,
    value: 1001,
    unit: " kg",
  };
  const full = getMetricCounterValueSlot({ input, theme });
  for (const frame of [0, 22, 40, 55, 80, 88, 150]) {
    const { value } = getMetricCountFromFrame({ input, frame, motion });
    const slot = getMetricCounterValueSlot({ input, theme, value });
    assert.deepEqual(slot.envelopeTexts, full.envelopeTexts);
    assert.equal(slot.text, `${value.toLocaleString("en-US")} kg`);
    const measured = getStockTextLayoutFromSlot(slot);
    assert.ok(measured.ok && measured.value.profile === "generic");
    const markup = _textMarkup(
      renderChart("metric-counter", input, source, frame),
      "value",
    );
    assert.ok(markup.includes(`aria-label="${slot.text}"`));
    assert.ok(markup.includes(`y="${slot.y}"`));
    assert.equal(measured.value.layout.lines[0].run.text, slot.text);
  }
});
test("bar frames pose the same intrinsic label and value slots after layout", () => {
  const source = getChartSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const input = stockContracts["bar-race"].fixtures[2].input;
  const shapes = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  for (const frame of [0, 12, 40, 52, 85, 116, 150]) {
    const state = getRaceProgressFromFrame({
      input,
      frame,
      stroke: theme.semantic.stroke,
      shapes,
      motion,
    });
    const bar = input.bars[0];
    const value = state.enter * (bar.start + (bar.end - bar.start) * state.t);
    const slots = getBarRaceRowSlots({ bar, index: 0, theme, value });
    assert.equal(slots[0].y, 29);
    assert.equal(slots[1].x, 0);
    assert.equal(slots[1].text, String(Math.round(value)));
    const y = 175 + (bar.from + (bar.to - bar.from) * state.t) * 77;
    const markup = renderChart("bar-race", input, source, frame);
    assert.ok(_textMarkup(markup, "bars.0.label").includes(`y="${y + 29}"`));
    assert.ok(
      _textMarkup(markup, "bars.0.value").includes(`x="${220 + value * 6}"`),
    );
  }
});

import { getPillTextSlot } from "../graphics-common/getSharedGraphicTextSlots";

test("scoped actual figure roles preserve transformed units fallback glyphs and cap-aligned badges", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    figure: {
                      transform: "uppercase",
                      numeric: "normal",
                      letterSpacing: 0.03,
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
  const theme = makeResolvedVideoThemeFromSource(source);
  const input = {
    ...stockContracts["metric-counter"].defaultInput,
    value: 111,
    unit: " ß↦",
  };
  const report = getChartReport("metric-counter", input, source);
  assert.ok(report.ok);
  const value = report.layouts.value;
  assert.ok(value.profile === "generic");
  const run = value.layout.lines[0].run;
  assert.equal(run.text, "111 SS↦");
  assert.ok(
    run.graphemes.some((glyph) => {
      return glyph.text === "↦" && glyph.source.fontId !== run.source.fontId;
    }),
  );
  const markup = _textMarkup(
    renderChart("metric-counter", input, source),
    "value",
  );
  assert.equal(markup.replace(/<[^>]+>/g, ""), run.text);
  const badge = report.layouts["displayCopy.fictionalData"].slot;
  assert.equal(badge.policy, "single-line");
  assert.ok(badge.policy === "single-line");
  const expected = getPillTextSlot({
    theme,
    text: badge.text,
    x: 748,
    y: 44,
    width: 148,
  });
  assert.equal(badge.y, expected.y);
  assert.deepEqual(badge.availableBounds, expected.availableBounds);
});
