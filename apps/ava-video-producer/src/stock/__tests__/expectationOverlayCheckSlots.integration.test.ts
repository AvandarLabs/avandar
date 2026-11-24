import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getLiteralUnderlinesFromRun } from "../../textMetrics/literalDataText/getLiteralUnderlinesFromRun";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { ExpectationOverlayCheck } from "../presets/ExpectationOverlayCheck/ExpectationOverlayCheck";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const preset = "expectation-overlay-check";
test("expectation overlay declares exact sheet values, repeated labels and delayed verdicts", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, input).map((slot) => {
      return slot.slotId;
    }),
    [
      "exampleLabel",
      ...input.tests.flatMap((_, index) => {
        return [
          `tests.${index}.label`,
          `tests.${index}.inputLabel`,
          `tests.${index}.labels.expected`,
          `tests.${index}.labels.observed`,
          `tests.${index}.expected`,
          `tests.${index}.observed`,
          `tests.${index}.verdict`,
        ];
      }),
    ],
  );
  const minimum = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "minimum";
  })!.input;
  assert.equal(
    fixtures.slots(preset, minimum).some((slot) => {
      return slot.slotId === "tests.0.observed";
    }),
    false,
  );
  const hidden = fixtures.slots(preset, { ...input, showInputs: false });
  assert.equal(
    hidden.some((slot) => {
      return slot.slotId.endsWith(".inputLabel");
    }),
    false,
  );
});

test("expectation overlay preserves shipped Classic and curated fixture outcomes", () => {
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
test("expectation checked paint retains intrinsic sheet glyphs through lower and hinge poses", () => {
  for (const fixture of stockContracts[preset].fixtures.filter((candidate) => {
    return candidate.id !== "dense";
  }))
    for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
      const input = fixture.input;
      const source = getChartSource(font);
      const theme = makeResolvedVideoThemeFromSource(source);
      const motion = makeVideoMotionFromTokens(theme.semantic.motion);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true);
      for (const frame of [0, 43, 62, 88, 100, 109, 150]) {
        const markup = fixtures.render(preset, input, source, frame);
        const ids = [
          ...markup.matchAll(/<text[^>]*data-text-slot="([^"]+)"/g),
        ].map((match) => {
          return match[1];
        });
        const expected = [
          "exampleLabel",
          ...input.tests.flatMap((item, index) => {
            return [
              `tests.${index}.label`,
              ...(input.showInputs ? [`tests.${index}.inputLabel`] : []),
              `tests.${index}.labels.expected`,
              `tests.${index}.labels.observed`,
              `tests.${index}.expected`,
              ...(item.observed !== null ? [`tests.${index}.observed`] : []),
              ...(frame >= 109 ? [`tests.${index}.verdict`] : []),
            ];
          }),
        ];
        assert.deepEqual([...ids].sort(), expected.sort());
        for (const id of ids)
          assertGeospatialSlotPaint(report.layouts[id], markup);
        const registration = motion.ramp(
          frame,
          43,
          motion.scale(45),
          motion.travel.easing,
        );
        const separation = motion.ramp(
          frame,
          89,
          motion.scale(19),
          motion.travel.easing,
        );
        for (const [index, item] of input.tests.entries()) {
          const y = 130 + index * 145;
          const state =
            item.observed === null
              ? "unobserved"
              : item.expected === item.observed
                ? "match"
                : "mismatch";
          const top =
            (input.sheetMotion === "hinge"
              ? y + 20
              : y - 45 + 65 * registration) -
            (state === "match" ? 0 : 39) * separation;
          assert.ok(
            markup.includes(
              `data-expected-sheet="${item.id}" transform="translate(510 ${top})"`,
            ),
          );
        }
      }
    }
});
test("expectation font boundary names the heading beside the arriving sheet", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    exampleLabel: "W".repeat(48),
  };
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font, 2.2),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: { graphic: { data: { letterSpacing: 0.5 } } },
                },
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
  assert.deepEqual(
    report.issues.map((issue) => {
      return [issue.slotId, issue.reason];
    }),
    [["exampleLabel", "height-overflow"]],
  );
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: source("figtreeStudio"),
        element: "none",
        children: createElement(ExpectationOverlayCheck, {
          id: "expectation-boundary",
          input,
          frame: 62,
          accent: "red",
        }),
      }),
    );
  }, /exampleLabel/);
});
test("expectation literal sheet bounds preserve actual data role sizes and missing sources", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    tests: [{ ...base.tests[0], expected: "W".repeat(20), observed: null }],
  };
  const source = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { size: 20 } } } },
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
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "tests.0.expected" && issue.reason === "word-overflow"
      );
    }),
  );
  assert.equal(
    fixtures.slots(preset, input).some((slot) => {
      return slot.slotId === "tests.0.observed";
    }),
    false,
  );
});
test("expectation exact markers and post-table underlines agree with all twelve painted instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    tests: [
      {
        ...base.tests[0],
        expected: "a\tCafe\u0301\r\n",
        observed: "a\tCafe\u0301\r\n",
      },
    ],
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"])
    for (const weight of ["400", "500", "600", "700"]) {
      const source = GeneralFitTextFixtures.source(font, weight, 0.05);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, true, JSON.stringify(report.issues));
      const layout = report.layouts["tests.0.expected"];
      assert.ok(layout.profile === "generic");
      assert.equal(layout.style.font.fontId, font);
      assert.equal(layout.style.font.weight, Number(weight));
      assert.equal(layout.layout.lines[0].text, "a⇥Café␍↵");
      const markup = fixtures.render(preset, input, source);
      assertGeospatialSlotPaint(layout, markup);
      const underlines = getLiteralUnderlinesFromRun(
        layout.layout.lines[0].run,
      );
      assert.ok(underlines.ok);
      const block = markup.match(
        /data-text-slot="tests.0.expected"[^>]*>.*?<\/text><g[^>]*>(.*?)<\/g>/s,
      );
      assert.ok(block);
      const rectangles = [
        ...block[1].matchAll(
          /data-literal-underline="" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g,
        ),
      ].map((match) => {
        return match.slice(1).map(Number);
      });
      assert.deepEqual(
        rectangles,
        underlines.value.map(({ bounds }) => {
          return [
            layout.slot.x + bounds.xMin,
            layout.slot.y + bounds.yMin,
            bounds.width,
            bounds.height,
          ];
        }),
      );
    }
});
test("expectation disabled inputs and unused verdict copy stay absent while errors keep literal identities", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    showInputs: false,
    tests: [{ ...base.tests[0], inputLabel: "界", observed: null }],
    labels: { ...base.labels, match: "界", mismatch: "界" },
  };
  assert.equal(fixtures.report(preset, input).ok, true);
  const report = fixtures.report(preset, {
    ...input,
    tests: [{ ...input.tests[0], expected: "界" }],
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "tests.0.expected" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  for (const invalid of [
    {},
    { ...base, tests: [] },
    { ...base, tests: [{ ...base.tests[0], expected: "W".repeat(21) }] },
    { ...base, tests: [base.tests[0], base.tests[0]] },
  ])
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
});
test("expectation Classic literal admission and conditional glyph neighbors remain explicit", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    exampleLabel: "A",
    labels: {
      expected: "A",
      observed: "A",
      match: "A",
      mismatch: "A",
      untested: "A",
    },
    tests: [{ ...base.tests[0], label: "A", inputLabel: "A" }],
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
  assert.equal(fixtures.report(preset, input, source("inter")).ok, false);
});

test("expectation rounded-sheet clearance includes the actual whitespace underline", () => {
  const base = stockContracts[preset].defaultInput;
  const input = (expected: string) => {
    return {
      ...base,
      showStateGlyphs: false,
      tests: [{ ...base.tests[0], expected, observed: null }],
    };
  };
  for (const font of ["figtreeStudio", "inter", "jetbrainsMono"]) {
    const source = getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          { other: { video: { semantic: { corner: { scale: 100 } } } } },
        ],
      },
    });
    assert.equal(fixtures.report(preset, input("·"), source).ok, true);
    assert.deepEqual(
      fixtures.report(preset, input(" "), source).issues.map((issue) => {
        return [issue.slotId, issue.reason];
      }),
      [["tests.0.expected", "word-overflow"]],
    );
  }
});
test("expectation state glyph reservation is omitted exactly when the glyph is disabled", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    tests: [
      { ...base.tests[0], expected: "W".repeat(20), observed: "W".repeat(20) },
    ],
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                stroke: { default: 12, scale: 3 },
                text: { graphic: { data: { size: 19.5 } } },
              },
            },
          },
        },
      ],
    },
  });
  const withGlyph = fixtures.report(preset, input, source);
  assert.ok(
    withGlyph.issues.some((issue) => {
      return (
        issue.slotId === "tests.0.observed" && issue.reason === "word-overflow"
      );
    }),
  );
  const withoutGlyph = fixtures.report(
    preset,
    { ...input, showStateGlyphs: false },
    source,
  );
  assert.ok(withoutGlyph.layouts["tests.0.observed"]);
  assert.equal(
    withoutGlyph.issues.some((issue) => {
      return issue.slotId === "tests.0.observed";
    }),
    false,
  );
});
