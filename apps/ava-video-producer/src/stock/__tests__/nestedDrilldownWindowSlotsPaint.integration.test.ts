/** Nested Drilldown Window painted spans, 12 faces, legacy role, glyphs. */
import assert from "node:assert/strict";
import test from "node:test";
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

test("nested drilldown window checked paint matches Node preflight across setup, subgroup, moving, and settled frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const motion = makeVideoMotionFromTokens(
      makeResolvedVideoThemeFromSource(source).semantic.motion,
    );
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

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
  });
});

test("nested drilldown window preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    records: [
      { id: "a", label: "Paper", groups: ["A\nB", "  S"] as [string, string] },
      { id: "b", label: "Ink", groups: ["A\nB", "R"] as [string, string] },
      { id: "c", label: "Labels", groups: ["  ", "  S"] as [string, string] },
      {
        id: "d",
        label: "Folders",
        groups: ["A\nB", "  S"] as [string, string],
      },
    ],
    selectionPath: ["A\nB", "  S"],
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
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
      assert.equal(pathLayout.style.font.weight, Number(weight));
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
        groups: [
          index === 2 ? "S" : "WWWWWWWWWWWWWWWWWW",
          index === 1 ? "R" : "T",
        ] as [string, string],
      };
    }),
    dimensions: ["A", "B"] as [string, string],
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
                      data: { size: 48, weight: "700", letterSpacing: 0.4 },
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
    genericReport.issues.some((issue) => {
      return issue.slotId === "selectionPath.0";
    }),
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
        groups: ["界", record.groups[1]] as [string, string],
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
