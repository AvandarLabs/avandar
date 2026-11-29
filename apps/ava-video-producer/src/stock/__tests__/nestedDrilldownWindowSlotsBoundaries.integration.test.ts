import assert from "node:assert/strict";
import test from "node:test";
/** Nested Drilldown Window face, corner, miter, stroke, envelope checks. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "nested-drilldown-window";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _getBounds(
  input: unknown,
  source: ReturnType<typeof _patchSemantic>,
  slotId: string,
) {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _pair(first: string, second: string): [string, string] {
  return [first, second];
}

test("nested drilldown window admits JetBrains Mono and rejects Figtree on the same literal breadcrumb boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const wideGroup = "W".repeat(16);
  const boundaryInput = {
    ...base,
    records: base.records.map((record, index) => {
      return {
        ...record,
        groups: _pair(index === 2 ? "South" : wideGroup, record.groups[1]),
      };
    }),
    selectionPath: [wideGroup, "Stored"],
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 17, weight: 700 } } },
  };
  const monoSource = _patchSemantic(dataSizePatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(dataSizePatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "selectionPath.0", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /selectionPath\.0|parentGroups\.0\.label/);
});

test("nested drilldown window applies additive rounded-corner insets on parent compartments and record slips", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic({ corner: { chip: 12, scale: 3 } }, "inter");
  const square = _patchSemantic({ corner: { chip: 12, scale: 0 } }, "inter");
  ["parentGroups.0.label", "records.0.label", "records.1.label"].forEach(
    (slotId) => {
      const roundedBounds = _getBounds(base, rounded, slotId);
      const squareBounds = _getBounds(base, square, slotId);
      assert.ok(roundedBounds.x > squareBounds.x, `${slotId}: left inset`);
      assert.ok(
        roundedBounds.x + roundedBounds.width <
          squareBounds.x + squareBounds.width,
        `${slotId}: right inset`,
      );
    },
  );
});

test("nested drilldown window enforces exact 90-degree chevron miter bounds and inset-frame scaled strokes", () => {
  const base = stockContracts[preset].defaultInput;
  const source = _patchSemantic({}, "inter");
  const rootBounds = _getBounds(base, source, "labels.root");
  const path0Bounds = _getBounds(base, source, "selectionPath.0");
  const path1Bounds = _getBounds(base, source, "selectionPath.1");
  assert.equal(rootBounds.x + rootBounds.width, 392 - 0.5 / Math.SQRT2);
  assert.equal(path0Bounds.x, 398 + 0.5 * Math.SQRT2);
  assert.equal(path0Bounds.x + path0Bounds.width, 658 - 0.5 / Math.SQRT2);
  assert.equal(path1Bounds.x, 664 + 0.5 * Math.SQRT2);

  const thickStroke = _patchSemantic(
    { stroke: { default: 1, scale: 3 } },
    "inter",
  );
  const windowInput = { ...base, selectionStyle: "window" as const };
  const insetInput = { ...base, selectionStyle: "inset-frame" as const };
  const windowDetail = _getBounds(windowInput, thickStroke, "labels.detail");
  const insetDetail = _getBounds(insetInput, thickStroke, "labels.detail");
  assert.equal(windowDetail.y + windowDetail.height, 294 - 1.5);
  assert.equal(insetDetail.y + insetDetail.height, 294 - 7.5);
  const windowSubgroup = _getBounds(
    windowInput,
    thickStroke,
    "subgroups.0.label",
  );
  const insetSubgroup = _getBounds(
    insetInput,
    thickStroke,
    "subgroups.0.label",
  );
  assert.equal(windowSubgroup.y, 294 + 1.5);
  assert.equal(insetSubgroup.y, 294 + 7.5);
});

test("nested drilldown window enforces frame-invariant contextHeading envelopes for early dimensions.0 text", () => {
  const base = stockContracts[preset].defaultInput;
  const wideDim0 = {
    ...base,
    dimensions: _pair("W".repeat(22), "State"),
    labels: { ...base.labels, context: "Parent" },
  };
  const wideTrackingInter = _patchSemantic(
    { text: { graphic: { data: { letterSpacing: 0.4 } } } },
    "inter",
  );
  const wideSlot = fixtures
    .slots(preset, wideDim0, wideTrackingInter)
    .find(propEq("slotId", "contextHeading"));
  assert.deepEqual(wideSlot?.envelopeTexts, ["W".repeat(22), "Parent"]);
  assert.equal(wideSlot?.availableBounds?.y, 118 + 0.5 / Math.SQRT2);
  const shortHeadingBounds = _getBounds(
    { ...wideDim0, dimensions: _pair("A", "B") },
    wideTrackingInter,
    "contextHeading",
  );
  assert.ok(shortHeadingBounds.y < 118);

  const interTheme = _patchSemantic({}, "inter");
  const missingGlyphEarlyDim = {
    ...base,
    dimensions: _pair("雪", "State"),
    labels: { ...base.labels, context: "Parent" },
  };
  const failingReport = fixtures.report(
    preset,
    missingGlyphEarlyDim,
    interTheme,
  );
  assert.equal(failingReport.ok, false);
  assert.ok(
    _hasIssue(failingReport, "contextHeading", "unsupported-sequence"),
    JSON.stringify(failingReport.issues),
  );
  const controlReport = fixtures.report(
    preset,
    {
      ...missingGlyphEarlyDim,
      dimensions: _pair("Region", "State"),
    },
    interTheme,
  );
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
});

test("nested drilldown window bounds 8-record middle-pose window bottom, non-selected subgroup top stroke, and selected-parent receding slips", () => {
  const base = stockContracts[preset].defaultInput;
  const eightSelected = {
    ...base,
    selectionStyle: "inset-frame" as const,
    selectionPath: ["North", "Stored"],
    records: Array.from({ length: 8 }, (_unused, index) => {
      return {
        id: `r${index}`,
        label: index === 7 ? "WWWWWWWWWWWWWW WWWWWgg" : `Item ${index}`,
        groups: _pair("North", "Stored"),
      };
    }),
  };
  const interCompact = _patchSemantic({}, "inter", 1.3);
  const eightFail = fixtures.report(preset, eightSelected, interCompact);
  assert.equal(eightFail.ok, false);
  assert.ok(
    _hasIssue(eightFail, "records.7.label", "height-overflow"),
    JSON.stringify(eightFail.issues),
  );
  const eightControl = {
    ...eightSelected,
    records: eightSelected.records.map((record, index) => {
      return index === 7 ? { ...record, label: "Item 7" } : record;
    }),
  };
  const eightPass = fixtures.report(preset, eightControl, interCompact);
  assert.equal(eightPass.ok, true, JSON.stringify(eightPass.issues));

  const nonSelectedSubgroupInput = {
    ...base,
    selectionStyle: "inset-frame" as const,
    selectionPath: ["North", "a"],
    records: [
      { id: "a", label: "Paper", groups: _pair("North", "a") },
      { id: "b", label: "Ink", groups: _pair("North", "Review") },
      { id: "c", label: "Labels", groups: _pair("South", "a") },
      { id: "d", label: "Folders", groups: _pair("North", "a") },
    ],
  };
  const thickInset = _patchSemantic({ stroke: { scale: 3 } }, "inter");
  const subgroupFail = fixtures.report(
    preset,
    nonSelectedSubgroupInput,
    thickInset,
  );
  assert.equal(subgroupFail.ok, false);
  assert.ok(
    _hasIssue(subgroupFail, "subgroups.1.label", "height-overflow"),
    JSON.stringify(subgroupFail.issues),
  );
  const subgroupOk = fixtures.report(
    preset,
    {
      ...nonSelectedSubgroupInput,
      records: nonSelectedSubgroupInput.records.map((record, index) => {
        return index === 1
          ? { ...record, groups: _pair("North", "c") }
          : record;
      }),
    },
    thickInset,
  );
  assert.equal(subgroupOk.ok, true, JSON.stringify(subgroupOk.issues));

  const recedingInput = {
    ...base,
    records: [
      { id: "a", label: "Paper", groups: _pair(",", ".") },
      { id: "b", label: "Ink", groups: _pair(",", "..") },
      { id: "c", label: "Labels", groups: _pair(",", ".") },
      { id: "d", label: "Folders", groups: _pair(",", ".") },
    ],
    selectionPath: [",", "."],
    dimensions: _pair("a", "b"),
    labels: { title: "t", root: "r", detail: "d", context: "c" },
  };
  const allDetailInput = {
    ...recedingInput,
    records: recedingInput.records.map((record) => {
      return { ...record, groups: _pair(",", ".") };
    }),
  };
  const giantData = _patchSemantic(
    { text: { graphic: { data: { size: 120 } } } },
    "figtreeStudio",
  );
  const recedingFail = fixtures.report(preset, recedingInput, giantData);
  assert.equal(recedingFail.ok, false);
  assert.ok(
    _hasIssue(recedingFail, "parentGroups.0.label", "height-overflow"),
    JSON.stringify(recedingFail.issues),
  );
  const allDetailPass = fixtures.report(preset, allDetailInput, giantData);
  assert.equal(allDetailPass.ok, true, JSON.stringify(allDetailPass.issues));
});
