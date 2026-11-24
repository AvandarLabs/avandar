import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { LateTypeEvidence } from "../presets/LateTypeEvidence/LateTypeEvidence";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "late-type-evidence";
test("late evidence declares all lexical sources and delayed outputs with the actual body counter", () => {
  const input = stockContracts[preset].defaultInput;
  const slots = fixtures.slots(preset, input);
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "labels.column",
      "copy.source",
      "copy.result",
      "labels.provisional",
      "labels.rows",
      "labels.text",
      "values.count",
      ...input.values.map((_, index) => {
        return `values.${index}.source`;
      }),
      ...input.values.map((_, index) => {
        return `values.${index}.output`;
      }),
    ],
  );
  assert.equal(
    slots.find((slot) => {
      return slot.slotId === "values.count";
    })?.tokenPath,
    "text.graphic.body",
  );
  const changed = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "changed";
  })!.input;
  assert.ok(
    fixtures.slots(preset, changed).some((slot) => {
      return slot.slotId === "labels.review";
    }),
  );
  assert.equal(
    fixtures.slots(preset, changed).some((slot) => {
      return slot.slotId === "labels.text";
    }),
    false,
  );
});

test("late evidence retains all shipped fixtures in Classic and curated data/body faces", () => {
  for (const fixture of stockContracts[preset].fixtures)
    for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
      const report = fixtures.report(
        preset,
        fixture.input,
        getChartSource(font),
      );
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
    }
});
test("late evidence checked paint keeps local intrinsic runs during late arrival and transfer", () => {
  const input = stockContracts[preset].defaultInput;
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getChartSource(font);
    const theme = makeResolvedVideoThemeFromSource(source);
    const motion = makeVideoMotionFromTokens(theme.semantic.motion);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true);
    for (const frame of [13, 56, 75, 100, 101, 120, 139, 150]) {
      const markup = fixtures.render(preset, input, source, frame);
      const ids = [
        ...markup.matchAll(/<text[^>]*data-text-slot="([^"]+)"/g),
      ].map((match) => {
        return match[1];
      });
      const expected = [
        "copy.context",
        "labels.column",
        "copy.source",
        "copy.result",
        "labels.provisional",
        "labels.rows",
        "values.count",
        ...(frame >= 101 ? ["labels.text"] : []),
        ...input.values.flatMap((_, index) => {
          return frame >=
            (index === 3 ? 56 : 13 + index * motion.stagger.list) &&
            (frame < 101 || frame >= 139)
            ? [`values.${index}.source`]
            : [];
        }),
        ...(frame >= 101
          ? input.values.map((_, index) => {
              return `values.${index}.output`;
            })
          : []),
      ];
      assert.deepEqual([...ids].sort(), expected.sort());
      for (const id of ids) {
        const layout = report.layouts[id];
        assert.ok(layout, id);
        const index = layout.slot.fieldPath[1];
        let pose;
        if (
          typeof index === "number" &&
          id.endsWith(".source") &&
          index === input.values.length - 1
        ) {
          const progress = motion.ramp(frame, 56, 44, motion.entrance.easing);
          pose = { x: 88, y: layout.slot.y + 16 * (1 - progress) };
        }
        if (typeof index === "number" && id.endsWith(".output")) {
          const progress = motion.ramp(
            frame,
            101 + index * motion.stagger.list,
            motion.scale(28),
            motion.travel.easing,
          );
          pose = { x: 88 + 476 * progress, y: layout.slot.y };
        }
        assertGeospatialSlotPaint(layout, markup, pose);
      }
      assert.equal(ids.includes("labels.text"), frame >= 101);
      assert.equal(
        ids.filter((id) => {
          return id.endsWith(".output");
        }).length,
        frame >= 101 ? 4 : 0,
      );
    }
  }
});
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
test("late evidence raw data preserves source casing, markers and all twelve font instances", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    values: ["12", "8", "4", "a\tCafe\u0301\r\n"],
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"])
    for (const weight of ["400", "500", "600", "700"]) {
      const source = getScopedVideoThemeSource({
        outer: GeneralFitTextFixtures.source(font, weight, 0.05),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: { body: { family: "inter", lineHeight: 1.5 } },
                    },
                  },
                },
              },
            },
          ],
        },
      });
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const literal = report.layouts["values.3.source"];
      const count = report.layouts["values.count"];
      assert.ok(literal.profile === "generic" && count.profile === "generic");
      assert.equal(literal.style.font.fontId, font);
      assert.equal(literal.style.font.weight, Number(weight));
      assert.equal(count.style.font.fontId, "inter");
      assert.equal(literal.layout.lines[0].text, "a⇥Café␍↵");
      assertGeospatialSlotPaint(
        literal,
        fixtures.render(preset, input, source, 150),
      );
      assertGeospatialSlotPaint(
        count,
        fixtures.render(preset, input, source, 150),
      );
    }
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
test("late evidence strict numeric lexical inputs and missing late glyphs retain exact identities", () => {
  const input = stockContracts[preset].defaultInput;
  for (const invalid of [
    {},
    { ...input, values: ["1e2", "2", "A"] },
    { ...input, labels: { ...input.labels, column: "W".repeat(31) } },
  ])
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  const report = fixtures.report(preset, {
    ...input,
    values: ["1", "2", "界"],
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "values.2.source" &&
        issue.reason === "unsupported-sequence"
      );
    }),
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
test("late evidence omits post-transfer originals while retaining exact lexical outputs", () => {
  const input = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "changed";
  })!.input;
  const markup = fixtures.render(preset, input);
  assert.equal(
    (markup.match(/data-text-slot="values.[0-9]+.source"/g) ?? []).length,
    0,
  );
  assert.equal(
    (markup.match(/data-text-slot="values.[0-9]+.output"/g) ?? []).length,
    4,
  );
  assert.ok(markup.includes('data-text-slot="labels.review"'));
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
