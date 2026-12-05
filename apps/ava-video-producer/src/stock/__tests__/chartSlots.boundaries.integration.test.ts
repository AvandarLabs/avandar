import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { barRaceInputSchema } from "../presets/BarRace/BarRace.schema";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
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
    test(`BarRace schema reports exact ${name} ${field} rank issues`, () => {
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
      const result = barRaceInputSchema.safeParse(input);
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

test("BarRace schema accepts complete two-bar rank permutations", () => {
  const input = {
    ...stockContracts["bar-race"].defaultInput,
    bars: stockContracts["bar-race"].defaultInput.bars
      .slice(0, 2)
      .map((bar, index) => {
        return { ...bar, from: index, to: 1 - index };
      }),
  };
  assert.deepEqual(barRaceInputSchema.parse(input), input);
});

CHART_PRESETS.forEach((preset) => {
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
    const tooLong = {
      ...stockContracts[preset].defaultInput,
      heading: "x".repeat(53),
    };
    assert.equal(capability.structuralSchema.safeParse(tooLong).success, false);

    [null, {}, { ...first, extra: true }].forEach((rawInput) => {
      assert.throws(() => {
        return parseStockInput({ preset, theme, rawInput });
      });
    });
    const rawInput = {
      ...stockContracts[preset].defaultInput,
      heading: "مرحبا",
    };
    assert.equal(
      stockContracts[preset].textLayout?.structuralSchema.safeParse(rawInput)
        .success,
      true,
    );
    const report = getChartReport(preset, rawInput, source);
    assert.equal(report.ok, false);
    assert.ok(report.issues.some(propEq("reason", "unsupported-sequence")));
    assert.throws(() => {
      return renderChart(preset, rawInput, source);
    }, /unsupported-sequence/);
  });
});
CHART_PRESETS.forEach((preset) => {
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
    assert.ok(report.issues.some(propEq("reason", "unsupported-geometry")));
    assert.equal(
      getChartReport(
        preset,
        stockContracts[preset].defaultInput,
        getChartSource("jetbrainsMono", 1.3),
      ).ok,
      false,
    );
  });
});
CHART_PRESETS.forEach((preset) => {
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
    assert.ok(failed.issues.some(propEq("slotId", "heading")));
    assert.doesNotThrow(() => {
      return renderChart(preset, input, narrow);
    });
    assert.throws(() => {
      return renderChart(preset, input, wide);
    }, /heading/);
  });
});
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
});

function _getOversizedLegendTheme(themeId: "classic" | "figtree-studio") {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [
      {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  choice: { size: "355" },
                },
              },
            },
          },
        },
      },
    ],
  });
}

function _renderOversizedLegend(
  theme: ReturnType<typeof _getOversizedLegendTheme>,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: VideoThemeSnapshots.toSource({
        snapshot: theme,
        overrideIds: [],
      }),
      element: "none",
      children: createElement(StockGraphic, { preset: "bar-race", frame: 150 }),
    }),
  );
}

test("a curated Bar Race legend reports the authored label when it crosses the canvas", () => {
  const theme = _getOversizedLegendTheme("figtree-studio");
  const report = getStockRequestTextFitReport({
    request: { preset: "bar-race" },
    theme,
  });
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some(({ slotId, reason, field }) => {
      return (
        slotId === "bars.3.legend" &&
        reason === "word-overflow" &&
        field === "input.bars.3.label"
      );
    }),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return _renderOversizedLegend(theme);
  }, /bars\.0\.legend: (word|height)-overflow/u);
});

test("Classic Bar Race admits and draws an unbounded legend", () => {
  const theme = _getOversizedLegendTheme("classic");
  const markup = _renderOversizedLegend(theme);
  assert.match(
    markup,
    /<text x="734" y="552"[^>]*font-size="355"[^>]*>Delta<\/text>/u,
  );
  const report = getStockRequestTextFitReport({
    request: { preset: "bar-race" },
    theme,
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});
