import assert from "node:assert/strict";
import test from "node:test";
/** Chart Focus Edit painted spans, 12 faces, Classic, and missing glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";

const preset = "chart-focus-edit";

test("chart focus edit checked paint matches Node preflight across setup and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    [36, 76, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      Object.keys(report.layouts).forEach((slotId) => {
        assertGeospatialSlotPaint(report.layouts[slotId], markup);
      });
    });
  });
});

test("chart focus edit paints measured labels and values across all twelve primary face instances", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    ([400, 500, 600, 700] as const).forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: fixtures.theme(font, 1.5),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: {
                        data: {
                          weight,
                          letterSpacing: 0.04,
                          transform: "uppercase",
                        },
                        value: { weight },
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const labelLayout = report.layouts["categories.1.label"];
      assert.ok(labelLayout.profile === "generic");
      assert.equal(labelLayout.style.font.fontId, font);
      assert.equal(labelLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(labelLayout, markup);
      assertGeospatialSlotPaint(report.layouts["scale.max"], markup);
      assertGeospatialSlotPaint(report.layouts["categories.1.value"], markup);
      assertGeospatialSlotPaint(report.layouts["unitLabel"], markup);
    });
  });
});

test("chart focus edit retains Classic unbounded value role while generic rejects overflowing numeric values", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    axisMaximum: 10000,
    categories: [
      { id: "paper", label: "Paper", value: 9999.123456 },
      { id: "ink", label: "Ink", value: 7000 },
    ],
  };
  const largeValue = (font: string) => {
    return getScopedVideoThemeSource({
      outer: fixtures.theme(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      value: { size: 32, weight: 700 },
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
  assert.equal(fixtures.report(preset, input, largeValue("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeValue("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeValue("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "categories.0.value")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeValue("inter"), 150);
  }, /categories\.0\.value/);
});

test("chart focus edit rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    categories: [
      { id: "paper", label: "界", value: 4 },
      { id: "ink", label: "Ink", value: 7 },
    ],
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "categories.0.label" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /categories\.0\.label/);
});
