import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures as fixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "paired-contrast";
test("paired contrast declares every criterion and both alternative labels", () => {
  const slots = fixtures.slots(preset, stockContracts[preset].defaultInput);
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "question",
      "comparisonLabel",
      "alternatives.0.label",
      "alternatives.1.label",
      "criteria.0.label",
      "criteria.0.leftText",
      "criteria.0.rightText",
      "criteria.1.label",
      "criteria.1.leftText",
      "criteria.1.rightText",
    ],
  );
});
test("paired focus expansion remains behind checked row copy at its mid-expansion pose", () => {
  const input = stockContracts[preset].defaultInput;
  const report = fixtures.report(preset, input);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = fixtures.render(preset, input, undefined, 108);
  const band = markup.indexOf('data-comparison-band="handoff"');
  const text = markup.indexOf('data-text-slot="criteria.1.leftText"');
  assert.ok(band >= 0 && band < text);
  const width = Number(
    markup.slice(band, text).match(/width="([0-9.]+)"/)?.[1],
  );
  assert.ok(width > 168 && width < 848);
});

test("paired fixtures preserve Classic and classify curated CJK coverage", () => {
  for (const fixture of stockContracts[preset].fixtures) {
    assert.equal(
      fixtures.report(preset, fixture.input, getChartSource("arial")).ok,
      true,
    );
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      const source = getChartSource(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(
        report.ok,
        fixture.id !== "dense",
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      if (!report.ok) {
        assert.ok(
          report.issues.every((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source);
        }, /paired-contrast.*question/);
        continue;
      }
      for (const frame of [0, 25, 50, 108, 150]) {
        const markup = fixtures.render(preset, fixture.input, source, frame);
        assert.equal(
          (markup.match(/<text\b/g) ?? []).length,
          Object.keys(report.layouts).length,
        );
        Object.values(report.layouts).forEach((layout) => {
          return assertGeospatialSlotPaint(layout, markup);
        });
      }
    }
  }
});
test("paired alternative labels respect a real-font neighbor boundary", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    alternatives: stockContracts[preset].defaultInput.alternatives.map(
      (alternative) => {
        return { ...alternative, label: "W".repeat(24) };
      },
    ),
  };
  assert.equal(
    fixtures.report(preset, input, getChartSource("jetbrainsMono", 4)).ok,
    true,
  );
  const report = fixtures.report(
    preset,
    input,
    getChartSource("figtreeStudio", 4),
  );
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [
      ["alternatives.0.label", "height-overflow"],
      ["alternatives.1.label", "height-overflow"],
      ["criteria.0.leftText", "height-overflow"],
      ["criteria.0.rightText", "height-overflow"],
    ],
  );
  assert.throws(() => {
    return fixtures.render(preset, input, getChartSource("figtreeStudio", 4));
  }, /paired-contrast.*alternatives\.0\.label/);
});
test("paired schemas reject partial and semantically invalid references", () => {
  for (const input of [
    {},
    { ...stockContracts[preset].defaultInput, focusCriterionId: "missing" },
    { ...stockContracts[preset].defaultInput, question: "Q".repeat(61) },
  ]) {
    assert.throws(() => {
      return fixtures.slots(preset, input);
    });
  }
});

test("paired-contrast checked paint selects all twelve real instances through its data role", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    question: "a\tCafe\u0301 01 ␍",
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    for (const weight of ["400", "500", "600", "700"]) {
      const source = fixtures.source(font, weight);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const markup = fixtures.render(preset, input, source);
      Object.values(report.layouts).forEach((layout) => {
        return assertGeospatialSlotPaint(layout, markup);
      });
      const heading = report.layouts.question;
      assert.ok(heading.profile === "generic");
      assert.equal(heading.style.font.fontId, font);
      assert.equal(heading.style.font.weight, Number(weight));
      assert.equal(heading.layout.lines[0].text, "A CAFÉ 01 ␍");
      const glyphs = heading.layout.lines.flatMap((line) => {
        return line.run.graphemes;
      });
      const accent = glyphs.find((glyph) => {
        return glyph.text === "É";
      });
      const control = glyphs.find((glyph) => {
        return glyph.text === "␍";
      });
      assert.deepEqual([accent?.start, accent?.end], [5, 7]);
      assert.equal(control?.source.fontId, "controlSymbols");
      assert.equal(control?.source.weight, 400);
      assert.equal(heading.style.figures, "tabular");
    }
  }
});
test("paired-contrast retains large Classic tracking edits while generic reports actual geometry", () => {
  const input = stockContracts[preset].defaultInput;
  assert.equal(
    fixtures.report(preset, input, fixtures.source("arial", "700", 5)).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fixtures.source("arial", "700", 5));
  });
  assert.throws(() => {
    return fixtures.render(preset, input, fixtures.source("inter", "700", 5));
  }, new RegExp(preset));
  const generic = fixtures.report(
    preset,
    input,
    fixtures.source("inter", "700", 5),
  );
  assert.equal(generic.ok, false);
  assert.ok(
    generic.issues.some((issue) => {
      return ["line-overflow", "height-overflow", "word-overflow"].includes(
        issue.reason,
      );
    }),
  );
});

test("paired unfinished alternative arrival rejects rows at the tempo source token", () => {
  const source = fixtures.motionSource({ tempo: 0.8 });
  const report = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    source,
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.every((issue) => {
      return (
        issue.reason === "unsupported-geometry" &&
        issue.field === "motion.tempo"
      );
    }),
  );
  assert.deepEqual(report.issues[0].relatedSlots, [
    {
      item: preset,
      slotId: "alternatives.0.panel",
      fieldPath: ["alternatives", 0],
      tokenPath: "sketch.box",
    },
    {
      item: preset,
      slotId: "alternatives.1.panel",
      fieldPath: ["alternatives", 1],
      tokenPath: "sketch.box",
    },
  ]);
});

test("a valid thick focus underline rejects the three following-row regions", () => {
  const input = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "changed";
  })!.input;
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: { video: { semantic: { stroke: { default: 12, scale: 3 } } } },
        },
      ],
    },
  });
  const report = fixtures.report(preset, input, source);
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [
      ["criteria.1.label", "height-overflow"],
      ["criteria.1.leftText", "height-overflow"],
      ["criteria.1.rightText", "height-overflow"],
    ],
  );
  assert.throws(() => {
    return fixtures.render(preset, input, source, 150);
  }, /paired-contrast.*criteria\.1/);
});

test("underline checks retain nonoverlapping and zero-width counterparts", () => {
  const changed = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "changed";
  })!.input;
  [
    { stroke: 12, scale: 1, focus: "reader" },
    { stroke: 12, scale: 3, focus: "handoff" },
    { stroke: 0, scale: 3, focus: "reader" },
  ].forEach(({ stroke, scale, focus }) => {
    const input = { ...changed, focusCriterionId: focus };
    const source = getScopedVideoThemeSource({
      outer: getChartSource(),
      inner: {
        patches: [
          {
            other: {
              video: { semantic: { stroke: { default: stroke, scale } } },
            },
          },
        ],
      },
    });
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, source, 150);
    });
  });
});
test("a rough underline identifies the following-row source relation", () => {
  const input = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "changed";
  })!.input;
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
          },
        },
      ],
    },
  });
  const issues = fixtures
    .report(preset, input, source)
    .issues.filter((issue) => {
      return issue.slotId.startsWith("criteria.1.");
    });
  assert.equal(issues.length, 3);
  issues.forEach((issue) => {
    assert.equal(issue.reason, "unsupported-geometry");
    assert.equal(issue.field, "sketch.shape");
    assert.deepEqual(issue.relatedSlots, [
      {
        item: preset,
        slotId: "criteria.0.underline",
        fieldPath: ["focusCriterionId"],
        tokenPath: "sketch.shape",
      },
    ]);
  });
});
test("supported late row arrival reserves the underline against the static caption only while needed", () => {
  const original = stockContracts[preset].defaultInput;
  const input = {
    ...original,
    criteria: [...original.criteria, { ...original.criteria[1], id: "third" }],
    focusCriterionId: "third",
    showPairBrackets: false,
  };
  [1, 3].forEach((staggerScale) => {
    const source = getScopedVideoThemeSource({
      outer: getChartSource(),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  stroke: { default: 10, scale: 3 },
                  motion: { staggerScale },
                },
              },
            },
          },
        ],
      },
    });
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, staggerScale === 1, JSON.stringify(report.issues));
    if (staggerScale === 3) {
      assert.deepEqual(
        report.issues.map((issue) => {
          return [issue.slotId, issue.reason];
        }),
        [["comparisonLabel", "height-overflow"]],
      );
    }
  });
});
