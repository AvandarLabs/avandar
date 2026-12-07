import assert from "node:assert/strict";
import test from "node:test";
/** Field Conflict Choice painted spans, 12 faces, legacy role, glyphs. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";

const preset = "field-conflict-choice";

function _getFieldPaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, report };
}

function _assertBeforePaint(font: string) {
  const { input, source, report } = _getFieldPaint(font);
  const beforeMarkup = fixtures.render(preset, input, source, 36);
  [
    "recordTitle",
    "fields.0.label",
    "fields.0.candidates.0.sourceLabel",
    "fields.0.candidates.0.value",
    "fields.0.candidates.1.sourceLabel",
    "fields.0.candidates.1.value",
    "fields.1.label",
    "fields.1.candidates.0.sourceLabel",
    "fields.1.candidates.0.value",
    "fields.1.candidates.1.sourceLabel",
    "fields.1.candidates.1.value",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], beforeMarkup);
  });
}

function _assertTravelingPaint(font: string) {
  const { input, source, report } = _getFieldPaint(font);
  const travelingMarkup = fixtures.render(preset, input, source, 77);
  assertGeospatialSlotPaint(
    report.layouts["fields.0.candidates.0.heading"],
    travelingMarkup,
    { x: 56, y: 144 },
  );
  assertGeospatialSlotPaint(
    report.layouts["fields.0.candidates.0.value"],
    travelingMarkup,
    { x: 56, y: 184 },
  );
  assertGeospatialSlotPaint(
    report.layouts["fields.0.status"],
    travelingMarkup,
    {
      x: 56,
      y: 211,
    },
  );
}

function _assertSettledPaint(font: string) {
  const { input, source, report } = _getFieldPaint(font);
  const settledMarkup = fixtures.render(preset, input, source, 150);
  [
    "recordTitle",
    "fields.0.label",
    "fields.0.status",
    "fields.0.candidates.0.heading",
    "fields.0.candidates.0.sourceLabel",
    "fields.0.candidates.0.value",
    "fields.0.candidates.1.heading",
    "fields.0.candidates.1.sourceLabel",
    "fields.0.candidates.1.value",
    "fields.1.label",
    "fields.1.status",
    "fields.1.candidates.0.sourceLabel",
    "fields.1.candidates.0.value",
    "fields.1.candidates.1.sourceLabel",
    "fields.1.candidates.1.value",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
  });
}

test("field conflict choice checked paint matches Node preflight across initial, traveling, and settled frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    _assertBeforePaint(font);
    _assertTravelingPaint(font);
    _assertSettledPaint(font);
  });
});

test("field conflict choice preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    fields: [
      {
        ...base.fields[0],
        candidates: [
          { sourceId: "register", value: "a\nb" },
          { sourceId: "notes", value: "  " },
        ],
      },
      base.fields[1],
    ],
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const chosenValue = report.layouts["fields.0.candidates.0.value"];
      assert.ok(chosenValue.profile === "generic");
      assert.equal(chosenValue.style.font.fontId, font);
      assert.equal(chosenValue.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(chosenValue, markup);
      assertGeospatialSlotPaint(
        report.layouts["fields.0.candidates.1.value"],
        markup,
      );
      assertGeospatialSlotPaint(report.layouts["fields.0.status"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("field conflict choice retains large valid Classic data role while generic rejects overflowing literal values", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    recordTitle: "X",
    sources: [
      { id: "register", label: "R" },
      { id: "notes", label: "N" },
    ],
    fields: [
      {
        id: "name",
        label: "F",
        candidates: [
          { sourceId: "register", value: "VALUE-OVERFLOW-TEST-1" },
          { sourceId: "notes", value: "V" },
        ],
        chosenSourceId: "register",
      },
      {
        id: "loc",
        label: "G",
        candidates: [
          { sourceId: "register", value: "A" },
          { sourceId: "notes", value: "B" },
        ],
        chosenSourceId: null,
      },
    ],
    labels: { result: "R", selected: "S", unresolved: "U", alternatives: "A" },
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
    genericReport.issues.some(propEq("slotId", "fields.0.candidates.0.value")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /fields\.0\.candidates\.0\.value/);
});

test("field conflict choice rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    fields: [
      {
        ...base.fields[0],
        candidates: [
          { sourceId: "register", value: "界 value" },
          base.fields[0].candidates[1],
        ],
      },
      base.fields[1],
    ],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "fields.0.candidates.0.value" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /fields\.0\.candidates\.0\.value/);
});
