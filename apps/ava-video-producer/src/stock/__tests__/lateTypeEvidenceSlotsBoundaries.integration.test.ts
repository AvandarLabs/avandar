import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { LateTypeEvidence } from "../presets/LateTypeEvidence/LateTypeEvidence";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";

const preset = "late-type-evidence";

test("late evidence real-font literal boundary preserves complete source values", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    values: ["12", "8", "4", "W".repeat(16)],
    showOriginalStrings: false,
  };
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { size: 22 } } } },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(
    fixtures.report(preset, input, source("jetbrainsMono")).ok,
    true,
  );
  const report = fixtures.report(preset, input, source("figtreeStudio"));
  assert.equal(report.ok, false);
  assert.deepEqual(
    [
      ...new Set(
        report.issues.map((issue) => {
          return issue.slotId;
        }),
      ),
    ],
    ["values.3.source", "values.3.output"],
  );
  assert.ok(
    report.issues.every((issue) => {
      return issue.reason === "word-overflow";
    }),
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(LateTypeEvidence, {
          id: "evidence-boundary",
          input,
          frame: 150,
          accent: "red",
        }),
      }),
    );
  }, /values.3.output/);
});

test("late evidence reports uncertified bracket coexistence and the full late arrival hull", () => {
  const input = stockContracts[preset].defaultInput;
  const slow = fixtures.report(
    preset,
    input,
    GeneralFitTextFixtures.motionSource({ tempo: 0.5 }),
  );
  assert.deepEqual(
    slow.issues
      .filter((issue) => {
        return issue.slotId.endsWith(".output");
      })
      .map((issue) => {
        return [issue.field, issue.relatedSlots?.[0].slotId];
      }),
    Array.from({ length: 4 }, () => {
      return ["motion.tempo", "review.bracket"];
    }),
  );
  const overshoot = fixtures.report(
    preset,
    input,
    getScopedVideoThemeSource({
      outer: GeneralFitTextFixtures.motionSource({
        easingProfile: "authored",
        entrance: { easing: [0.3, -1, 0.7, 2] },
      }),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { size: 30 } } } },
              },
            },
          },
        ],
      },
    }),
  );
  assert.ok(
    overshoot.issues.some((issue) => {
      return issue.slotId === "values.3.source";
    }),
  );
  assert.equal(
    fixtures.report(
      preset,
      input,
      GeneralFitTextFixtures.motionSource({ tempo: 0.5 }, "arial"),
    ).ok,
    true,
  );
});

test("late evidence identifies unmeasured mixed-role neighbors and actual body effects", () => {
  const input = stockContracts[preset].defaultInput;
  const mixed = fixtures.report(
    preset,
    input,
    GeneralFitTextFixtures.source("figtreeStudio", "400", 0.05),
  );
  assert.deepEqual(
    mixed.issues.map((issue) => {
      return [issue.slotId, issue.reason, issue.relatedSlots?.[0].slotId];
    }),
    [["labels.rows", "unsupported-geometry", "values.count"]],
  );
  const theme = makeResolvedVideoThemeFromSource(getChartSource());
  const body = theme.semantic.text.graphic.body;
  const scoped = {
    ...theme,
    semantic: {
      ...theme.semantic,
      text: {
        ...theme.semantic.text,
        graphic: {
          ...theme.semantic.text.graphic,
          body: {
            ...body,
            glow: { spread: 0, blur: 4, opacity: 0.5, color: body.color },
          },
        },
      },
    },
  };
  const report = getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: stockContracts[preset].textLayout.getSlots({
      input,
      theme: scoped,
      canvas: { width: 960, height: 600 },
    }),
  });
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason, issue.field];
    }),
    [["values.count", "unsupported-geometry", "text.graphic.body"]],
  );
});

test("late evidence reserves the actual thick bracket beside settled output cells", () => {
  const input = stockContracts[preset].defaultInput;
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        { other: { video: { semantic: { stroke: { default: 400 } } } } },
      ],
    },
  });
  const report = fixtures.report(preset, input, source);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "values.0.output" && issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(report.issues),
  );
});

test("late evidence retains large Classic raw body and data roles while generic rejects actual cell ink", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    values: ["1", "2", "X"],
    copy: { context: "A", source: "A", result: "A" },
    labels: {
      column: "A",
      provisional: "A",
      text: "A",
      review: "A",
      rows: "A",
    },
  };
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 500, weight: "700", letterSpacing: 3 },
                      body: { size: 500, weight: "700", letterSpacing: 3 },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(fixtures.report(preset, input, source("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, source("arial"));
  });
  const generic = fixtures.report(preset, input, source("inter"));
  assert.ok(
    generic.issues.some((issue) => {
      return issue.slotId === "values.count";
    }),
  );
  assert.ok(
    generic.issues.some((issue) => {
      return issue.slotId === "values.0.source";
    }),
  );
});
