import assert from "node:assert/strict";
import test from "node:test";
/** Expiring Lease painted spans, 12 faces, Classic, and missing glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";

const preset = "expiring-lease";

test("expiring lease checked paint matches Node preflight across held and expired frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const heldMarkup = fixtures.render(preset, input, source, 36);
    [
      "participants.0.label",
      "participants.1.label",
      "participants.2.label",
      "permissionLabel",
      "copy.dock",
      "copy.held",
      "copy.example",
      "lifetime.value",
      "lifetime.unit",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], heldMarkup);
    });

    const expiredMarkup = fixtures.render(preset, input, source, 150);
    [
      "participants.0.label",
      "participants.1.label",
      "participants.2.label",
      "permissionLabel",
      "copy.dock",
      "copy.unassigned",
      "copy.expired",
      "copy.example",
      "lifetime.value",
      "lifetime.unit",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], expiredMarkup);
    });
  });
});

test("expiring lease paints measured captions and lifetime value across all twelve primary face instances", () => {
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
      const valueLayout = report.layouts["lifetime.value"];
      assert.ok(valueLayout.profile === "generic");
      assert.equal(valueLayout.style.font.fontId, font);
      assert.equal(valueLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(valueLayout, markup);
      assertGeospatialSlotPaint(report.layouts["lifetime.unit"], markup);
      assertGeospatialSlotPaint(report.layouts["copy.expired"], markup);
    });
  });
});

test("expiring lease retains Classic unbounded value role while generic rejects oversized lifetime value", () => {
  const input = stockContracts[preset].defaultInput;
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
                      value: { size: 64, weight: 700 },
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
    genericReport.issues.some(propEq("slotId", "lifetime.value")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeValue("inter"), 150);
  }, /lifetime\.value/);
});

test("expiring lease rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    permissionLabel: "界",
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "permissionLabel" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /permissionLabel/);
});
