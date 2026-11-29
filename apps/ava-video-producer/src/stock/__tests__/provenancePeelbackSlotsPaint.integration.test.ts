/** Provenance Peelback painted spans, underlines, and 12-instance checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { SvgAttributes } from "../../../tests/helpers/SvgAttributes";
import { getCitationUnderlineGeometry } from "../presets/ProvenancePeelback/getCitationUnderlineGeometry";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "provenance-peelback";

function _requireWrappedSlot(slot: TextSlot): WrappedTextSlot {
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped slot for ${slot.slotId}`);
  }
  return slot;
}

test("provenance peelback checked paint and citation underline match Node preflight across frames", () => {
  const input = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "changed";
  })!.input;
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    const source = getChartSource(font);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
    [0, 64, 104, 150].forEach((frame) => {
      const markup = fixtures.render(preset, input, source, frame);
      Object.values(report.layouts).forEach((layout) => {
        assertGeospatialSlotPaint(layout, markup);
      });
      const selectedExcerpt = _requireWrappedSlot(
        report.layouts["sources.1.excerpt"].slot,
      );
      const expected = getCitationUnderlineGeometry(selectedExcerpt);
      const underline = SvgAttributes.fromMarker({
        markup,
        marker: "citation-underline",
      });
      assert.equal(
        SvgAttributes.getNumberFromMarkup({
          attributes: underline,
          name: "x1",
        }),
        expected.x1,
      );
      assert.equal(
        SvgAttributes.getNumberFromMarkup({
          attributes: underline,
          name: "x2",
        }),
        expected.x2,
      );
      assert.equal(
        SvgAttributes.getNumberFromMarkup({
          attributes: underline,
          name: "y1",
        }),
        expected.y,
      );
      assert.equal(
        SvgAttributes.getNumberFromMarkup({
          attributes: underline,
          name: "y2",
        }),
        expected.y,
      );
    });
  });
});

test("provenance peelback underline tracks actual measured first-line width across faces and empty excerpts", () => {
  const base = stockContracts[preset].defaultInput;
  const monoReport = fixtures.report(
    preset,
    base,
    getChartSource("jetbrainsMono"),
  );
  const figtreeReport = fixtures.report(
    preset,
    base,
    getChartSource("figtreeStudio"),
  );
  const monoUnderline = getCitationUnderlineGeometry(
    _requireWrappedSlot(monoReport.layouts["sources.0.excerpt"].slot),
  );
  const figtreeUnderline = getCitationUnderlineGeometry(
    _requireWrappedSlot(figtreeReport.layouts["sources.0.excerpt"].slot),
  );
  assert.equal(monoUnderline.x1, 16);
  assert.equal(figtreeUnderline.x1, 16);
  assert.equal(monoUnderline.y, 96);
  assert.ok(monoUnderline.x2 > figtreeUnderline.x2);

  const minimum = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "minimum";
  })!.input;
  const emptyReport = fixtures.report(
    preset,
    minimum,
    getChartSource("figtreeStudio"),
  );
  const emptyUnderline = getCitationUnderlineGeometry(
    _requireWrappedSlot(emptyReport.layouts["sources.0.excerpt"].slot),
  );
  assert.deepEqual(emptyUnderline, { x1: 16, x2: 16, y: 96 });
});

test("provenance peelback normalizes whitespace and paints exact spans across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    summary: {
      label: "Review\n  note",
      text: "Check\tBay C\nregister",
    },
    citationLabel: "Cited\tline",
    sources: [
      {
        id: "register",
        title: "Sample\tregister",
        locator: "Row\nC",
        excerpt: "  Bay C\t|\nLabels  ",
      },
      {
        id: "notes",
        title: "Review\nnotes",
        locator: "Note\t2",
        excerpt: "Use\tthe register.",
      },
    ],
  };
  ["figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
    ["400", "500", "600", "700"].forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const summaryLabel = report.layouts["summary.label"];
      assert.ok(summaryLabel.profile === "generic");
      assert.equal(summaryLabel.style.font.fontId, font);
      assert.equal(summaryLabel.style.font.weight, Number(weight));
      assert.equal(summaryLabel.layout.lines[0].text, "REVIEW NOTE");
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(summaryLabel, markup);
      assertGeospatialSlotPaint(report.layouts.citationLabel, markup);
      assertGeospatialSlotPaint(report.layouts["sources.0.excerpt"], markup);
    });
  });
});
