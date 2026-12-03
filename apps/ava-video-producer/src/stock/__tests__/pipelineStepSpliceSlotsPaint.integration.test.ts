import assert from "node:assert/strict";
import test from "node:test";
/** Pipeline Step Splice painted spans, 12 faces, Classic, and glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";

const preset = "pipeline-step-splice";

test("pipeline step splice checked paint matches Node preflight across setup, mid-drop, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    [36, 72, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      Object.keys(report.layouts).forEach((slotId) => {
        assertGeospatialSlotPaint(report.layouts[slotId], markup);
      });
    });
  });
});

test("pipeline step splice paints measured step cards and literal preview values across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    preview: {
      ...base.preview,
      inputValue: "  A\tB  ",
      outputValue: "A B",
    },
  };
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
      const valueLayout = report.layouts["preview.inputValue"];
      assert.ok(valueLayout.profile === "generic");
      assert.equal(valueLayout.style.font.fontId, font);
      assert.equal(valueLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(valueLayout, markup);
      assertGeospatialSlotPaint(report.layouts["steps.1.label"], markup);
      assert.ok(markup.includes('data-preview-input="  A\tB  "'));
    });
  });
});

test("pipeline step splice retains Classic unbounded value role while generic rejects overflowing preview value", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    preview: {
      ...base.preview,
      inputValue: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    },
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
    genericReport.issues.some(propEq("slotId", "preview.inputValue")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeValue("inter"), 150);
  }, /preview\.inputValue/);
});

test("pipeline step splice rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    steps: [{ ...base.steps[0], label: "界" }, base.steps[1], base.steps[2]],
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "steps.0.label" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /steps\.0\.label/);
});
