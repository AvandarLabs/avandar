import assert from "node:assert/strict";
import { CuratedFontInstances } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import type { StockTextLayout } from "../contracts/stockTextLayout/stockTextLayout.types";

type GenericStockTextLayout = Extract<StockTextLayout, { profile: "generic" }>;

function _extractPaintedSpans({
  markup,
  slotId,
}: Readonly<{ markup: string; slotId: string }>) {
  const textMatch = markup.match(
    new RegExp(
      `<text[^>]*data-text-slot="${slotId.replaceAll(".", "\\.")}"[^>]*>(.*?)</text>`,
      "s",
    ),
  );
  assert.ok(textMatch, slotId);
  return [
    ...textMatch[1].matchAll(
      /<tspan x="([^"]+)" y="([^"]+)" font-family="([^"]+)" font-weight="([^"]+)" letter-spacing="([^"]+)"[^>]*>(.*?)<\/tspan>/gs,
    ),
  ].map((entry) => {
    return [
      Number(entry[1]),
      Number(entry[2]),
      _decode(entry[3]),
      Number(entry[4]),
      Number(entry[5]),
      _decode(entry[6]),
    ];
  });
}

function _buildExpectedSpans({
  measured,
  pose,
}: Readonly<{
  measured: GenericStockTextLayout;
  pose?: Readonly<{ x: number; y: number }>;
}>) {
  const baseline = measured.layout.lines[0]?.baseline ?? 0;
  return measured.layout.lines.flatMap((line) => {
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
}

function _decode(value: string): string {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

/** Checks report lines, positions and font sources against generic SVG. */
export function assertGeospatialSlotPaint(
  measured: StockTextLayout,
  markup: string,
  pose?: Readonly<{ x: number; y: number }>,
): void {
  assert.ok(measured.profile === "generic");
  const slotId = measured.slot.slotId;
  const spans = _extractPaintedSpans({ markup, slotId });
  const expected = _buildExpectedSpans({ measured, pose });
  assert.deepEqual(spans, expected, slotId);
}
