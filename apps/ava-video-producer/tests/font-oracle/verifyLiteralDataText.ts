import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { isDefined, promiseMapSequential, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FontOracle } from "../../scripts/fonts/fixtures/FontOracle";
import { GenericLiteralDataText } from "../../src/stock/primitives/LiteralDataText/GenericLiteralDataText";
import { getLiteralTextRunFromText } from "../../src/textMetrics/literalDataText/getLiteralTextRunFromText";
import { CuratedFontInstances } from "../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import { VideoFonts } from "../../src/videoTheme/videoFontRegistry/VideoFonts";
import type {
  TextRun,
  TextStyle,
} from "../../src/textMetrics/textMetrics.types";

type PrimaryFontInstance = (typeof CuratedFontInstances.all)[number];

type LiteralCombination = {
  instance: PrimaryFontInstance;
  fontSize: number;
  value: string;
};

type LiteralObservation = Awaited<ReturnType<typeof FontOracle.literal>>;

type AssertCombinationOptions = {
  combination: Readonly<LiteralCombination>;
  run: Readonly<TextRun>;
  observed: Readonly<LiteralObservation>;
};

const SAMPLE_FONT_SIZES = [12, 32] as const;
const SAMPLE_VALUES = [
  " ",
  " \t\r\n\u00a0",
  "a e\u0301\t\r\n\u00a001",
] as const;

function _buildLiteralStyle({
  instance,
  fontSize,
}: Readonly<{ instance: PrimaryFontInstance; fontSize: number }>): TextStyle {
  return {
    profile: "generic",
    font: instance.font,
    metricsSha256: instance.metricsSha256,
    fallbacks: CuratedFontInstances.getFallbacks(instance),
    fontSize,
    lineHeight: fontSize * 2,
    tracking: fontSize * 0.02,
    figures: "tabular",
    textTransform: "none",
  };
}

function _renderLiteralMarkup({
  combination,
  style,
  run,
}: Readonly<{
  combination: Readonly<LiteralCombination>;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun>;
}>): string {
  const { instance, fontSize, value } = combination;
  if (!VideoFonts.isVideoFontId(instance.fontId)) {
    throw new Error(`Unregistered font id ${instance.fontId}`);
  }
  return renderToStaticMarkup(
    createElement(GenericLiteralDataText, {
      value,
      x: 0,
      y: 0,
      highlight: "#ff0000",
      role: {
        fontId: instance.fontId,
        fontFamily: "unused",
        fontSize,
        fontWeight: instance.font.weight,
        color: "#000000",
        alpha: 1,
      },
      style,
      run,
    }),
  );
}

function _assertMarkerRectangles({
  combination,
  run,
  observed,
}: Readonly<AssertCombinationOptions>): void {
  const { fontSize, value } = combination;
  assert.equal(observed.rectangles.length, value === " " ? 1 : 5);
  const markerGlyphs = run.graphemes.filter((glyph) => {
    return /\s/u.test(value.slice(glyph.start, glyph.end));
  });
  observed.rectangles.forEach((rectangle, index) => {
    const glyph = markerGlyphs[index];
    const source = CuratedFontInstances.all.find((candidate) => {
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
}

function _assertSpansAndRaster({
  combination,
  run,
  observed,
}: Readonly<AssertCombinationOptions>): void {
  const { instance, fontSize } = combination;
  const label = `${instance.fontId}/${instance.instanceId}/${fontSize}`;
  assert.equal(
    observed.widths.length,
    run.graphemes.length,
    `${label}: observed span count mismatch`,
  );
  observed.widths.forEach((width, index) => {
    assert.ok(
      Math.abs(width - run.graphemes[index].advance) <= 1 / 64,
      `${label} glyph${index}: native${width} measured${run.graphemes[index].advance}`,
    );
  });
  // Existing font oracle policy: outward device rounding plus one raster
  // pixel for hinting. Numeric advances and rect coordinates use 1/64px.
  const ink = run.inkBounds;
  assert.ok(ink, `${label}: expected measured ink bounds`);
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

async function _verifyLiteralCombination({
  combination,
  previewIndex,
}: Readonly<{
  combination: Readonly<LiteralCombination>;
  previewIndex: number;
}>): Promise<string | undefined> {
  const { instance, fontSize, value } = combination;
  const style = _buildLiteralStyle({ instance, fontSize });
  const measured = getLiteralTextRunFromText({ text: value, style });
  assert.ok(measured.ok, JSON.stringify(measured));
  const markup = _renderLiteralMarkup({
    combination,
    style,
    run: measured.value,
  });
  const observed = await FontOracle.literal(markup);
  _assertMarkerRectangles({ combination, run: measured.value, observed });
  _assertSpansAndRaster({ combination, run: measured.value, observed });
  const isPreview =
    fontSize === 32 && instance.instanceId === "700" && value.startsWith("a");
  return isPreview
    ? `<g transform="translate(0 ${-220 + previewIndex * 110})"><text x="0" y="-48" font-family="sans-serif" font-size="16">${instance.font.provenance.familyName} / 700</text>${markup}</g>`
    : undefined;
}

/**
 * Verifies actual literal paint in pinned reference Chrome across 72
 * source/size/content combinations, including underline ink.
 */
export async function verifyLiteralDataText(): Promise<void> {
  const destination = ".temp/feat-video-producer-font-system/literal-data";
  await fs.mkdir(destination, { recursive: true });
  const combinations = CuratedFontInstances.all
    .filter(propEq("role", "primary"))
    .flatMap((instance) => {
      return SAMPLE_FONT_SIZES.flatMap((fontSize) => {
        return SAMPLE_VALUES.map((value) => {
          return { instance, fontSize, value };
        });
      });
    });
  let previewCount = 0;
  const previews = (
    await promiseMapSequential(combinations, async (combination) => {
      const preview = await _verifyLiteralCombination({
        combination,
        previewIndex: previewCount,
      });
      if (preview) {
        previewCount += 1;
      }
      return preview;
    })
  ).filter(isDefined);
  assert.equal(combinations.length, 72);
  assert.equal(previews.length, 3);
  await FontOracle.literal(
    previews.join(""),
    `${destination}/literal-data-families.png`,
  );
}
