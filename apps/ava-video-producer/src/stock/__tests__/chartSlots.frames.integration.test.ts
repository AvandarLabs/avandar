import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getRaceProgressFromFrame } from "../graphics-charts/BarRace/getRaceProgressFromFrame";
import { getBarRaceRowSlots } from "../presets/BarRace/getBarRaceTextSlots";
import { stockContracts } from "../registry/stockContracts";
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
test("bar frames pose the same intrinsic label and value slots after layout", () => {
  const source = getChartSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const input = stockContracts["bar-race"].fixtures[2].input;
  const shapes = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  [0, 12, 40, 52, 85, 116, 150].forEach((frame) => {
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
  });
});
