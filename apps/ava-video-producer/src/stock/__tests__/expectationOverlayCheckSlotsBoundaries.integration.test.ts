import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { ExpectationOverlayCheck } from "../presets/ExpectationOverlayCheck/ExpectationOverlayCheck";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";

const preset = "expectation-overlay-check";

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
  ]) {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  }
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

test("expectation rounded-sheet inset stays clamped to radiusY when vertical ink also overflows", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    showStateGlyphs: false,
    tests: [{ ...base.tests[0], expected: "WWWWWWWWWW", observed: null }],
  };
  const source = getScopedVideoThemeSource({
    outer: getChartSource("figtreeStudio"),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                corner: { scale: 5 },
                text: { graphic: { data: { size: 38 } } },
              },
            },
          },
        },
      ],
    },
  });
  const report = fixtures.report(preset, input, source);
  const reasons = report.issues
    .filter((issue) => {
      return issue.slotId === "tests.0.expected";
    })
    .map((issue) => {
      return issue.reason;
    });
  assert.ok(reasons.includes("height-overflow"), JSON.stringify(reasons));
  assert.ok(reasons.includes("word-overflow"), JSON.stringify(reasons));
});
