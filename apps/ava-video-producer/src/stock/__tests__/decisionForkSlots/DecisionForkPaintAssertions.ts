import assert from "node:assert/strict";
import { getTextFitReportFromContent } from "../../contracts/stockTextLayout/getTextFitReportFromContent";
import { assertGeospatialSlotPaint } from "../geospatialSlotAssertions";
import { DecisionForkTestFixtures } from "./DecisionForkTestFixtures";

const {
  contract: CONTRACT,
  slots: _slots,
  render: _render,
  gapSource: _gapSource,
} = DecisionForkTestFixtures;
function _decode(text: string): string {
  return text
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function _assertPaint(
  input = CONTRACT.defaultInput,
  font = "figtreeStudio",
  source = _gapSource(font),
) {
  const report = getTextFitReportFromContent({
    item: "decision-fork",
    revision: 0,
    slots: _slots(input, font, source),
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [0, 25, 98, 150, 179].forEach((frame) => {
    const markup = _render(input, font, frame, source);
    Object.values(report.layouts).forEach((value) => {
      const slotId = value.slot.slotId.replaceAll(".", "\\.");
      const texts = [
        ...markup.matchAll(
          new RegExp(
            `<text[^>]*data-text-slot="${slotId}"[^>]*>(.*?)</text>`,
            "gs",
          ),
        ),
      ];
      const joined = texts
        .map((match) => {
          return match[1];
        })
        .join("");
      assertGeospatialSlotPaint(
        value,
        `<text data-text-slot="${value.slot.slotId}">${joined}</text>`,
      );
    });
  });
  return report;
}

/** Shared native-SVG decoding and checked paint correspondence assertions. */
export const DecisionForkPaintAssertions = {
  /** Decodes the existing escaped glyph text read from SVG spans. */
  decode: _decode,
  /** Checks declared runs against SVG at the authored seek frames. */
  assertPaint: _assertPaint,
};
