import assert from "node:assert/strict";
import test from "node:test";
/** Source Refresh painted spans, 12 faces, legacy role, and glyph checks. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";

const preset = "state-preserving-source-refresh";

test("state preserving source refresh checked paint matches Node preflight across before, incoming, and applied frames", () => {
  const input = stockContracts[preset].defaultInput;
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const source = getChartSource(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);

    const incomingMarkup = fixtures.render(preset, input, source, 80);
    [
      "copy.context",
      "copy.before",
      "labels.derived",
      "labels.human",
      "records.0.id",
      "records.0.label",
      "records.0.status",
      "records.0.assignee",
      "records.1.id",
      "records.1.label",
      "records.2.id",
      "records.2.label",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], incomingMarkup);
    });
    assertGeospatialSlotPaint(
      report.layouts["records.0.sourceLabel"],
      incomingMarkup,
      { x: 220, y: 173 },
    );

    const appliedMarkup = fixtures.render(preset, input, source, 150);
    [
      "copy.context",
      "copy.after",
      "records.0.sourceLabel",
      "records.1.outcome",
      "records.2.outcome",
      "writeCount",
    ].forEach((slotId) => {
      assertGeospatialSlotPaint(report.layouts[slotId], appliedMarkup);
    });
  });
});

test("state preserving source refresh preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    records: [
      { ...base.records[0], id: "a\nb" },
      { ...base.records[1], id: "  " },
      base.records[2],
    ],
    sourceRows: [
      { id: "a\nb", label: "Site A North" },
      { id: "  ", label: "Site B" },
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
      const recordId = report.layouts["records.0.id"];
      assert.ok(recordId.profile === "generic");
      assert.equal(recordId.style.font.fontId, font);
      assert.equal(recordId.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(recordId, markup);
      assertGeospatialSlotPaint(report.layouts["records.1.id"], markup);
      assertGeospatialSlotPaint(report.layouts["writeCount"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("state preserving source refresh retains large valid Classic data role while generic rejects overflowing literal IDs", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    records: [
      { id: "REC-000001", label: "A", status: "S", assignee: "W" },
      { id: "REC-000002", label: "B", status: "S", assignee: "W" },
    ],
    sourceRows: [{ id: "REC-000001", label: "A2" }],
    labels: { derived: "D", human: "H", unchanged: "U", missing: "M" },
    copy: { context: "C", before: "B", after: "A" },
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
    genericReport.issues.some(propEq("slotId", "records.0.id")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /records\.0\.id/);
});

test("state preserving source refresh rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    records: [{ ...base.records[0], id: "界-1" }, base.records[1]],
    sourceRows: [{ id: "界-1", label: "Site A North" }],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "records.0.id" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /records\.0\.id/);
});
