import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import {
  barRaceInputSchema,
  barRaceStructuralInputSchema,
} from "../presets/BarRace/BarRace.schema";
import { stockContracts } from "../registry/stockContracts";
import {
  CHART_PRESETS,
  getChartReport,
  getChartSource,
  renderChart,
} from "./chartSlots.fixtures";

(["from", "to"] as const).forEach((field) => {
  [
    { name: "duplicate", ranks: [0, 0] },
    { name: "outside the authored collection", ranks: [0, 2] },
  ].forEach(({ name, ranks }) => {
    test(`both BarRace schemas report exact ${name} ${field} rank issues`, () => {
      const input = {
        ...stockContracts["bar-race"].defaultInput,
        bars: stockContracts["bar-race"].defaultInput.bars
          .slice(0, 2)
          .map((bar, index) => {
            return {
              ...bar,
              from: index,
              to: 1 - index,
              [field]: ranks[index],
            };
          }),
      };
      [barRaceInputSchema, barRaceStructuralInputSchema].forEach((schema) => {
        const result = schema.safeParse(input);
        assert.equal(result.success, false);
        if (!result.success) {
          assert.deepEqual(result.error.issues, [
            {
              code: "custom",
              path: ["bars"],
              message: "Each period needs one distinct rank per authored bar.",
            },
          ]);
        }
      });
    });
  });
});

test("both BarRace schemas accept complete two-bar rank permutations", () => {
  const input = {
    ...stockContracts["bar-race"].defaultInput,
    bars: stockContracts["bar-race"].defaultInput.bars
      .slice(0, 2)
      .map((bar, index) => {
        return { ...bar, from: index, to: 1 - index };
      }),
  };
  assert.deepEqual(barRaceInputSchema.parse(input), input);
  assert.deepEqual(barRaceStructuralInputSchema.parse(input), input);
});

for (const preset of CHART_PRESETS) {
  test(`${preset} preserves defaults and rejects partial malformed and unsupported copy`, () => {
    const source = getChartSource();
    const theme = makeResolvedVideoThemeFromSource(source);
    const capability = stockContracts[preset].textLayout;
    assert.ok(capability);
    assert.throws(() => {
      return capability.getSlots({
        input: {},
        theme,
        canvas: { width: 960, height: 600 },
      });
    });
    const first = parseStockInput({ preset, theme });
    const second = parseStockInput({ preset, theme });
    assert.deepEqual(first, stockContracts[preset].defaultInput);
    assert.notEqual(first, second);
    const tooLong =
      preset === "metric-counter"
        ? { ...stockContracts[preset].defaultInput, label: "x".repeat(41) }
        : { ...stockContracts[preset].defaultInput, heading: "x".repeat(53) };
    assert.equal(capability.structuralSchema.safeParse(tooLong).success, false);

    for (const rawInput of [null, {}, { ...first, extra: true }]) {
      assert.throws(() => {
        return parseStockInput({ preset, theme, rawInput });
      });
    }
    const rawInput =
      preset === "metric-counter"
        ? { ...stockContracts[preset].defaultInput, label: "مرحبا" }
        : { ...stockContracts[preset].defaultInput, heading: "مرحبا" };
    assert.equal(
      stockContracts[preset].textLayout?.structuralSchema.safeParse(rawInput)
        .success,
      true,
    );
    const report = getChartReport(preset, rawInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-sequence";
      }),
    );
    assert.throws(() => {
      return renderChart(preset, rawInput, source);
    }, /unsupported-sequence/);
  });
  test(`${preset} keeps unsupported rough geometry and narrow line height failures explicit`, () => {
    const rough = getScopedVideoThemeSource({
      outer: getChartSource(),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  sketch: {
                    box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = getChartReport(
      preset,
      stockContracts[preset].defaultInput,
      rough,
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-geometry";
      }),
    );
    assert.equal(
      getChartReport(
        preset,
        stockContracts[preset].defaultInput,
        getChartSource("jetbrainsMono", 1.3),
      ).ok,
      false,
    );
  });
}
for (const preset of ["bar-race", "line-trace"] as const) {
  test(`${preset} generic parser enters structural shape before actual font width`, () => {
    const input = {
      ...stockContracts[preset].defaultInput,
      heading: "W".repeat(32),
    };
    assert.equal(
      stockContracts[preset].inputSchema.safeParse(input).success,
      false,
    );
    assert.equal(
      stockContracts[preset].textLayout?.structuralSchema.safeParse(input)
        .success,
      true,
    );
    const narrow = getChartSource("jetbrainsMono");
    const wide = getChartSource("figtreeStudio");
    assert.equal(getChartReport(preset, input, narrow).ok, true);
    const failed = getChartReport(preset, input, wide);
    assert.equal(failed.ok, false);
    assert.ok(
      failed.issues.some((issue) => {
        return issue.slotId === "heading";
      }),
    );
    assert.doesNotThrow(() => {
      return renderChart(preset, input, narrow);
    });
    assert.throws(() => {
      return renderChart(preset, input, wide);
    }, /heading/);
  });
}
test("structural chart schemas retain numeric range rank and reference semantics", () => {
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const bar = stockContracts["bar-race"].defaultInput;
  assert.throws(() => {
    return parseStockInput({
      preset: "bar-race",
      theme,
      rawInput: {
        ...bar,
        bars: bar.bars.map((entry) => {
          return { ...entry, from: 0 };
        }),
      },
    });
  }, /distinct rank/);
  const line = stockContracts["line-trace"].defaultInput;
  assert.throws(() => {
    return parseStockInput({
      preset: "line-trace",
      theme,
      rawInput: { ...line, reference: [0, 1] },
    });
  }, /sample periods/);
  for (const value of [-1, 0.1, 1000000]) {
    assert.throws(() => {
      return parseStockInput({
        preset: "metric-counter",
        theme,
        rawInput: { ...stockContracts["metric-counter"].defaultInput, value },
      });
    });
  }
  assert.doesNotThrow(() => {
    return parseStockInput({
      preset: "metric-counter",
      theme,
      rawInput: { ...stockContracts["metric-counter"].defaultInput, value: 0 },
    });
  });
});
