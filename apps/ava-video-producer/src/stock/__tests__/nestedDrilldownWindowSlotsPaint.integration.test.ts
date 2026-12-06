import assert from "node:assert/strict";
import test from "node:test";
/** Nested Drilldown Window painted spans, 12 faces, legacy role, glyphs. */
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getDrillRecordLayoutFromInputAndFrame } from "../presets/NestedDrilldownWindow/getDrillRecordLayoutFromInputAndFrame";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";

const preset = "nested-drilldown-window";

type NestedDrilldownInput =
  (typeof stockContracts)[typeof preset]["defaultInput"];
type NestedDrilldownSource = ReturnType<typeof getChartSource>;
type NestedDrilldownReport = ReturnType<typeof fixtures.report>;
type NestedDrilldownMotion = ReturnType<typeof makeVideoMotionFromTokens>;

function _pair(first: string, second: string): [string, string] {
  return [first, second];
}

/** Asserts the setup frame: the context heading and the first record label. */
function _assertSetupFrame(
  options: Readonly<{
    input: NestedDrilldownInput;
    source: NestedDrilldownSource;
    report: NestedDrilldownReport;
  }>,
): void {
  const { input, source, report } = options;
  const setupMarkup = fixtures.render(preset, input, source, 36);
  const earlyHeading = getStockTextLayoutFromSlot({
    ...report.layouts["contextHeading"].slot,
    text: input.dimensions[0],
  });
  assert.ok(earlyHeading.ok);
  assertGeospatialSlotPaint(earlyHeading.value, setupMarkup);
  assertGeospatialSlotPaint(report.layouts["records.0.label"], setupMarkup, {
    x: 52,
    y: 231,
  });
}

/**
 * Asserts the subgroup frame: the heading, a dimension, and the subgroup
 * labels.
 */
function _assertSubgroupFrame(
  options: Readonly<{
    input: NestedDrilldownInput;
    source: NestedDrilldownSource;
    report: NestedDrilldownReport;
  }>,
): void {
  const { input, source, report } = options;
  const subgroupMarkup = fixtures.render(preset, input, source, 74);
  assertGeospatialSlotPaint(report.layouts["contextHeading"], subgroupMarkup);
  assertGeospatialSlotPaint(report.layouts["dimensions.1"], subgroupMarkup);
  assertGeospatialSlotPaint(
    report.layouts["subgroups.0.label"],
    subgroupMarkup,
  );
  assertGeospatialSlotPaint(
    report.layouts["subgroups.1.label"],
    subgroupMarkup,
  );
}

/**
 * Asserts the moving frame: the first record label at its frame-92 position.
 */
function _assertMovingFrame(
  options: Readonly<{
    input: NestedDrilldownInput;
    source: NestedDrilldownSource;
    report: NestedDrilldownReport;
    motion: NestedDrilldownMotion;
  }>,
): void {
  const { input, source, report, motion } = options;
  const midMarkup = fixtures.render(preset, input, source, 92);
  const midRec0 = getDrillRecordLayoutFromInputAndFrame({
    frame: 92,
    input,
    record: input.records[0],
    motion,
  });
  assertGeospatialSlotPaint(report.layouts["records.0.label"], midMarkup, {
    x: midRec0.x + 4,
    y: midRec0.y + 17,
  });
}

/**
 * Asserts the settled frame: every slot that is painted once the frame holds.
 */
function _assertSettledFrame(
  options: Readonly<{
    input: NestedDrilldownInput;
    source: NestedDrilldownSource;
    report: NestedDrilldownReport;
  }>,
): void {
  const { input, source, report } = options;
  const settledMarkup = fixtures.render(preset, input, source, 150);
  [
    "labels.title",
    "labels.root",
    "selectionPath.0",
    "selectionPath.1",
    "contextHeading",
    "parentGroups.0.label",
    "parentGroups.1.label",
    "labels.detail",
    "dimensions.1",
    "records.0.label",
    "records.3.label",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
  });
}

test("nested drilldown window checked paint matches Node preflight across setup, subgroup, moving, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const motion = makeVideoMotionFromTokens(
      makeResolvedVideoThemeFromSource(source).semantic.motion,
    );
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
    _assertSetupFrame({ input, source, report });
    _assertSubgroupFrame({ input, source, report });
    _assertMovingFrame({ input, source, report, motion });
    _assertSettledFrame({ input, source, report });
  });
});

test("nested drilldown window preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    records: [
      { id: "a", label: "Paper", groups: _pair("A\nB", "  S") },
      { id: "b", label: "Ink", groups: _pair("A\nB", "R") },
      { id: "c", label: "Labels", groups: _pair("  ", "  S") },
      { id: "d", label: "Folders", groups: _pair("A\nB", "  S") },
    ],
    selectionPath: ["A\nB", "  S"],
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
      const pathLayout = report.layouts["selectionPath.0"];
      assert.ok(pathLayout.profile === "generic");
      assert.equal(pathLayout.style.font.fontId, font);
      assert.equal(pathLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 74);
      assertGeospatialSlotPaint(pathLayout, markup);
      assertGeospatialSlotPaint(report.layouts["parentGroups.1.label"], markup);
      assertGeospatialSlotPaint(report.layouts["subgroups.0.label"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("nested drilldown window retains large valid Classic data role while generic rejects overflowing literal breadcrumbs", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    records: base.records.map((record, index) => {
      return {
        ...record,
        label: "P",
        groups: _pair(
          index === 2 ? "S" : "WWWWWWWWWWWWWWWWWW",
          index === 1 ? "R" : "T",
        ),
      };
    }),
    dimensions: _pair("A", "B"),
    selectionPath: ["WWWWWWWWWWWWWWWWWW", "T"],
    labels: { title: "T", root: "R", detail: "D", context: "C" },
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
    genericReport.issues.some(propEq("slotId", "selectionPath.0")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /selectionPath\.0|parentGroups\.0\.label/);
});

test("nested drilldown window rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    records: base.records.map((record) => {
      return {
        ...record,
        groups: _pair("界", record.groups[1]),
      };
    }),
    selectionPath: ["界"],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "selectionPath.0" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /selectionPath\.0/);
});
