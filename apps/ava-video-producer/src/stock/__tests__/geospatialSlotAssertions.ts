import assert from "node:assert/strict";
import { CuratedFontInstances } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import type { StockTextLayout } from "../contracts/stockTextLayout/stockTextLayout.types";
/** Checks report lines, positions and font sources against generic SVG. */
export function assertGeospatialSlotPaint(
  measured: StockTextLayout,
  markup: string,
  pose?: Readonly<{ x: number; y: number }>,
): void {
  assert.ok(measured.profile === "generic");
  const id = measured.slot.slotId;
  const text = markup.match(
    new RegExp(
      `<text[^>]*data-text-slot="${id.replaceAll(".", "\\.")}"[^>]*>(.*?)</text>`,
      "s",
    ),
  );
  assert.ok(text, id);
  const spans = [
    ...text[1].matchAll(
      /<tspan x="([^"]+)" y="([^"]+)" font-family="([^"]+)" font-weight="([^"]+)" letter-spacing="([^"]+)"[^>]*>(.*?)<\/tspan>/gs,
    ),
  ].map((match) => {
    return [
      Number(match[1]),
      Number(match[2]),
      _decode(match[3]),
      Number(match[4]),
      Number(match[5]),
      _decode(match[6]),
    ];
  });
  const baseline = measured.layout.lines[0]?.baseline ?? 0;
  const expected = measured.layout.lines.flatMap((line) => {
    const anchor =
      measured.slot.anchor === "middle"
        ? line.run.advance / 2
        : measured.slot.anchor === "end"
          ? line.run.advance
          : 0;
    return line.run.graphemes.map((glyph) => {
      return [
        (pose?.x ?? measured.slot.x) - anchor + glyph.x,
        measured.slot.policy === "single-line"
          ? (pose?.y ?? measured.slot.y)
          : (pose?.y ?? measured.slot.y) + line.baseline - baseline,
        CuratedFontInstances.getFontFamilyFromTextSource(glyph.source),
        glyph.source.weight,
        0,
        glyph.text,
      ];
    });
  });
  assert.deepEqual(spans, expected, id);
}
function _decode(value: string): string {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}
