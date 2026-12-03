import assert from "node:assert/strict";
import test from "node:test";
import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getUnionFromBounds } from "../../textMetrics/getUnionFromBounds";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getBarRaceRowSlots } from "../presets/BarRace/getBarRaceTextSlots";
import { getChartCounterRange } from "../presets/legacy/getChartCounterRange";
import {
  getCounterEnvelopeTexts,
  buildChartCounterText,
} from "../presets/legacy/getCounterEnvelopeTexts";
import { getMetricCounterValueSlot } from "../presets/MetricCounter/getMetricCounterTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";

function _overshoot() {
  return makeResolvedVideoThemeFromSource(
    getScopedVideoThemeSource({
      outer: getChartSource(),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  motion: {
                    reveal: { easing: [0.3, -1, 0.6, 2] },
                    travel: { easing: [0.3, -1, 0.6, 2] },
                  },
                },
              },
            },
          },
        ],
      },
    }),
  );
}
function _bounds(
  texts: readonly string[],
  slot: ReturnType<typeof getMetricCounterValueSlot>,
) {
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  assert.ok(style.ok && style.value.profile === "generic");
  const resolvedStyle = style.value;
  return getUnionFromBounds(
    texts.map((text) => {
      const run = getTextRunFromText({ text, style: resolvedStyle });
      assert.ok(run.ok);
      return run.value.bounds;
    }),
  );
}
test("metric producer reserves signed and above-target states permitted by effective easing", () => {
  const theme = _overshoot();
  const input = {
    ...stockContracts["metric-counter"].defaultInput,
    value: 999,
  };
  const slot = getMetricCounterValueSlot({ input, theme });
  assert.ok(slot.envelopeTexts);
  const range = getChartCounterRange({ theme, to: input.value });
  assert.deepEqual(range, {
    minimum: -999,
    maximum: 1998,
    hasNegativeZero: true,
  });
  const expected = getCounterEnvelopeTexts({ ...range, slot, grouped: true });
  assert.ok(expected);
  assert.deepEqual(_bounds(slot.envelopeTexts, slot), _bounds(expected, slot));
});
test("bar producer bounds both overlapping ramps using all interval products", () => {
  const theme = _overshoot();
  const bar = {
    ...stockContracts["bar-race"].defaultInput.bars[0],
    start: 20,
    end: 80,
  };
  const slot = getBarRaceRowSlots({ bar, index: 0, theme })[1];
  assert.ok(slot.envelopeTexts);
  const range = getChartCounterRange({ theme, from: 20, to: 80, isBar: true });
  assert.deepEqual(range, {
    minimum: -140,
    maximum: 280,
    hasNegativeZero: true,
  });
  const expected = getCounterEnvelopeTexts({ ...range, slot });
  assert.ok(expected);
  assert.deepEqual(_bounds(slot.envelopeTexts, slot), _bounds(expected, slot));
});
test("signed bounded DP matches exhaustive formatted intervals including locale negative zero", () => {
  const theme = _overshoot();
  const input = {
    ...stockContracts["metric-counter"].defaultInput,
    value: 10,
    unit: " ß↦",
  };
  const original = getMetricCounterValueSlot({ input, theme });
  [false, true].forEach((grouped) => {
    [0.03, -0.8].forEach((tracking) => {
      const slot = {
        ...original,
        role: {
          ...original.role,
          letterSpacing: tracking,
          fontVariantNumeric: "normal" as const,
          textTransform: "uppercase" as const,
        },
      };
      const witnesses = getCounterEnvelopeTexts({
        minimum: -111,
        maximum: 1001,
        hasNegativeZero: true,
        unit: input.unit,
        grouped,
        slot,
      });
      assert.ok(witnesses && witnesses.length <= 6);
      const expected = [
        ...Array.from({ length: 1113 }, (_, index) => {
          return buildChartCounterText(index - 111, input.unit, grouped);
        }),
        buildChartCounterText(-0, input.unit, grouped),
      ];
      assert.deepEqual(_bounds(witnesses, slot), _bounds(expected, slot));
    });
  });
  const slot = { ...original, text: "0", width: 624 };
  assert.deepEqual(
    [
      ...(getCounterEnvelopeTexts({
        minimum: -0,
        maximum: 0,
        hasNegativeZero: true,
        grouped: true,
        slot,
      }) ?? []),
    ].sort(),
    ["-0", "0"].sort(),
  );
  assert.equal(buildChartCounterText(-0, "", false), "0");
  assert.equal(buildChartCounterText(-0, "", true), "-0");
  assert.throws(() => {
    return getCounterEnvelopeTexts({ minimum: -Infinity, maximum: 1, slot });
  }, /value: invalid-input counterRange/);
});

test("valid schema extremes stay within the derived seven-digit range guard", () => {
  const theme = _overshoot();
  const input = {
    ...stockContracts["metric-counter"].defaultInput,
    value: 999999,
  };
  const range = getChartCounterRange({ theme, to: input.value });
  assert.deepEqual(range, {
    minimum: -999999,
    maximum: 1999998,
    hasNegativeZero: true,
  });
  assert.doesNotThrow(() => {
    return getMetricCounterValueSlot({ input, theme });
  });
  [0, 100].forEach((start) => {
    [0, 100].forEach((end) => {
      const bar = {
        ...stockContracts["bar-race"].defaultInput.bars[0],
        start,
        end,
      };
      const interval = getChartCounterRange({
        theme,
        from: start,
        to: end,
        isBar: true,
      });
      assert.ok(Math.max(-interval.minimum, interval.maximum) <= 600);
      assert.doesNotThrow(() => {
        return getBarRaceRowSlots({ bar, index: 0, theme });
      });
    });
  });
});

test("counter bounds select the effective easing profile instead of dormant authored curves", () => {
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                motion: {
                  easingProfile: "gentle",
                  easingProfiles: { gentle: [0.3, -0.5, 0.6, 1.5] },
                },
              },
            },
          },
        },
      ],
    },
  });
  const theme = makeResolvedVideoThemeFromSource(source);
  assert.deepEqual(getChartCounterRange({ theme, to: 10 }), {
    minimum: -5,
    maximum: 15,
    hasNegativeZero: true,
  });
  assert.deepEqual(
    getChartCounterRange({ theme, from: 20, to: 80, isBar: true }),
    { minimum: -55, maximum: 165, hasNegativeZero: true },
  );
});
