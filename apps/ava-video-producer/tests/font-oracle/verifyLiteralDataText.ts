/** Actual literal paint in the pinned reference Chrome. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FontOracle } from "../../scripts/fonts/fixtures/FontOracle";
import { GenericLiteralDataText } from "../../src/stock/primitives/LiteralDataText/GenericLiteralDataText";
import { getLiteralTextRunFromText } from "../../src/textMetrics/literalDataText/getLiteralTextRunFromText";
import {
  CURATED_FONT_INSTANCES,
  getFallbacksFromFontInstance,
} from "../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import type { TextStyle } from "../../src/textMetrics/textMetrics.types";

/** Verifies 72 source/size/content combinations, including underline ink. */
export async function verifyLiteralDataText(): Promise<void> {
  let combinations = 0;
  const previews: string[] = [];
  const destination = ".temp/feat-video-producer-font-system/literal-data";
  await fs.mkdir(destination, { recursive: true });
  for (const instance of CURATED_FONT_INSTANCES.filter(({ role }) => {
    return role === "primary";
  })) {
    for (const fontSize of [12, 32]) {
      for (const value of [" ", " \t\r\n\u00a0", "a e\u0301\t\r\n\u00a001"]) {
        combinations += 1;
        const style: TextStyle = {
          profile: "generic",
          font: instance.font,
          metricsSha256: instance.metricsSha256,
          fallbacks: getFallbacksFromFontInstance(instance),
          fontSize,
          lineHeight: fontSize * 2,
          tracking: fontSize * 0.02,
          figures: "tabular",
          textTransform: "none",
        };
        const measured = getLiteralTextRunFromText({ text: value, style });
        assert.ok(measured.ok, JSON.stringify(measured));
        const markup = renderToStaticMarkup(
          createElement(GenericLiteralDataText, {
            value,
            x: 0,
            y: 0,
            highlight: "#ff0000",
            role: {
              fontId: instance.fontId as "inter",
              fontFamily: "unused",
              fontSize,
              fontWeight: instance.font.weight,
              color: "#000000",
              alpha: 1,
            },
            style,
            run: measured.value,
          }),
        );
        if (
          fontSize === 32 &&
          instance.instanceId === "700" &&
          value.startsWith("a")
        ) {
          previews.push(
            `<g transform="translate(0 ${-220 + previews.length * 110})"><text x="0" y="-48" font-family="sans-serif" font-size="16">${instance.font.provenance.familyName} / 700</text>${markup}</g>`,
          );
        }
        const observed = await FontOracle.literal(markup);
        assert.equal(observed.rectangles.length, value === " " ? 1 : 5);
        const markerGlyphs = measured.value.graphemes.filter((glyph) => {
          return /\s/u.test(value.slice(glyph.start, glyph.end));
        });
        observed.rectangles.forEach((rectangle, index) => {
          const glyph = markerGlyphs[index];
          const source = CURATED_FONT_INSTANCES.find((candidate) => {
            return (
              candidate.fontId === glyph.source.fontId &&
              candidate.instanceId === glyph.source.instanceId
            );
          })!.font;
          assert.ok(Math.abs(rectangle.x - glyph.x) <= 1 / 64);
          assert.ok(Math.abs(rectangle.width - glyph.advance) <= 1 / 64);
          assert.ok(
            Math.abs(
              rectangle.y +
                (source.underline!.position * fontSize) / source.unitsPerEm,
            ) <=
              1 / 64,
          );
          assert.ok(
            Math.abs(
              rectangle.height -
                (source.underline!.thickness * fontSize) / source.unitsPerEm,
            ) <=
              1 / 64,
          );
        });
        assert.equal(
          observed.widths.length,
          measured.value.graphemes.length,
          `${instance.fontId}/${instance.instanceId}/${fontSize}: observed span count mismatch`,
        );
        observed.widths.forEach((width, index) => {
          assert.ok(
            Math.abs(width - measured.value.graphemes[index].advance) <= 1 / 64,
            `${instance.fontId}/${instance.instanceId}/${fontSize} glyph${index}: native${width} measured${measured.value.graphemes[index].advance}`,
          );
        });
        // Existing font oracle policy: outward device rounding plus one raster
        // pixel for hinting. Numeric advances and rect coordinates use 1/64px.
        const ink = measured.value.inkBounds!;
        assert.ok(observed.raster.xMin >= Math.floor(ink.xMin) - 1);
        assert.ok(observed.raster.xMax <= Math.ceil(ink.xMax) + 1);
        assert.ok(
          observed.raster.yMin >= Math.floor(ink.yMin) - 1,
          JSON.stringify({
            font: instance.fontId,
            weight: instance.instanceId,
            fontSize,
            raster: observed.raster,
            ink,
          }),
        );
        assert.ok(observed.raster.yMax <= Math.ceil(ink.yMax) + 1);
        assert.ok(
          observed.raster.yMax > 0,
          "underline pixels must actually paint below the baseline",
        );
      }
    }
  }
  assert.equal(combinations, 72);
  assert.equal(previews.length, 3);
  await FontOracle.literal(
    previews.join(""),
    `${destination}/literal-data-families.png`,
  );
}
