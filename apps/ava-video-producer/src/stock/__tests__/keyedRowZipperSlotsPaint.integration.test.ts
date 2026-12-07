import assert from "node:assert/strict";
import test from "node:test";
/** Keyed Row Zipper painted spans, 12 faces, legacy role, and glyphs. */
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getJoinRowLayoutFromInputAndFrame } from "../presets/KeyedRowZipper/getJoinRowLayoutFromInputAndFrame";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";

const preset = "keyed-row-zipper";

function _getKeyedPaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, motion, report };
}

function _assertSetupPaint(font: string) {
  const { input, source, report } = _getKeyedPaint(font);
  const setupMarkup = fixtures.render(preset, input, source, 36);
  ["labels.title", "labels.left", "labels.right", "labels.key"].forEach(
    (slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], setupMarkup);
    },
  );
}

function _assertMidPaint(font: string) {
  const { input, source, motion, report } = _getKeyedPaint(font);
  const midMarkup = fixtures.render(preset, input, source, 72);
  const midRight2 = getJoinRowLayoutFromInputAndFrame({
    input,
    frame: 72,
    side: "right",
    row: input.rightRows[2],
    index: 2,
    motion,
  });
  assertGeospatialSlotPaint(report.layouts["rightRows.2.key"], midMarkup, {
    x: midRight2.x + 12,
    y: midRight2.y + 14,
  });
  assertGeospatialSlotPaint(report.layouts["rightRows.2.value"], midMarkup, {
    x: midRight2.x + 12,
    y: midRight2.y + 33,
  });
}

function _assertSettledPaint(font: string) {
  const { input, source, report } = _getKeyedPaint(font);
  const settledMarkup = fixtures.render(preset, input, source, 150);
  [
    "labels.title",
    "labels.result",
    "labels.unmatched",
    "leftRows.0.key",
    "leftRows.0.value",
    "leftRows.1.key",
    "leftRows.1.value",
    "leftRows.1.missingPartner",
    "leftRows.2.key",
    "leftRows.2.value",
    "rightRows.0.key",
    "rightRows.0.value",
    "rightRows.1.key",
    "rightRows.1.value",
    "rightRows.2.key",
    "rightRows.2.value",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
  });
}

test("keyed row zipper checked paint matches Node preflight across setup, moving, and settled frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    _assertSetupPaint(font);
    _assertMidPaint(font);
    _assertSettledPaint(font);
  });
});

test("keyed row zipper preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    leftRows: [
      { key: "A\nB", value: "  Paper" },
      { key: "  ", value: "Ink" },
    ],
    rightRows: [{ key: "A\nB", value: "Bay  A" }],
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    ([400, 500, 600, 700] as const).forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: getChartSource(font, 1.5),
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
                          numeric: "tabular-nums",
                        },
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
      const keyLayout = report.layouts["leftRows.0.key"];
      assert.ok(keyLayout.profile === "generic");
      assert.equal(keyLayout.style.font.fontId, font);
      assert.equal(keyLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(keyLayout, markup);
      assertGeospatialSlotPaint(report.layouts["leftRows.0.value"], markup);
      assertGeospatialSlotPaint(report.layouts["leftRows.1.key"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("keyed row zipper retains large valid Classic data role while generic rejects overflowing literal keys", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    leftRows: [{ key: "WWWWWWWWWW", value: "P" }],
    rightRows: [{ key: "WWWWWWWWWW", value: "B" }],
    labels: {
      title: "T",
      left: "L",
      right: "R",
      key: "K",
      result: "J",
      unmatched: "U",
      missing: "M",
    },
    showUnmatchedTray: false,
  };
  const largeRole = (font: string) => {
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
                      data: { size: 48, weight: 700, letterSpacing: 0.4 },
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
  assert.equal(fixtures.report(preset, input, largeRole("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeRole("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeRole("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "leftRows.0.key")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /leftRows\.0\.key/);
});

test("keyed row zipper rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    leftRows: [{ key: "界", value: "Paper" }],
    rightRows: [{ key: "界", value: "Bay" }],
    showUnmatchedTray: false,
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "leftRows.0.key" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /leftRows\.0\.key/);
});
