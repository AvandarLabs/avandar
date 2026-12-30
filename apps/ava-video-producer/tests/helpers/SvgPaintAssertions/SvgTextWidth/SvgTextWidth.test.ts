/** Style-aware SVG text measurement for curated faces and Classic fallback. */

import assert from "node:assert/strict";
import test from "node:test";
import { getTextRunFromText } from "../../../../src/textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../../src/textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromSource } from "../../../../src/videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeSnapshots } from "../../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { SvgTextWidth } from "./SvgTextWidth";
import type { TextStyle } from "../../../../src/textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../../src/videoTheme/videoTheme.types";

function _makeCuratedTheme({
  fontId,
  weight = "400",
}: Readonly<{
  fontId: "figtreeStudio" | "inter" | "jetbrainsMono";
  weight?: "400" | "500" | "600" | "700";
}>): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromSource(
    VideoThemeSnapshots.toSource({
      snapshot: {
        themeId: `svg-width-${fontId}-${weight}`,
        patches: [],
        documents: [
          {
            schemaVersion: 1,
            id: `svg-width-${fontId}-${weight}`,
            label: "SVG width test",
            extends: "classic",
            other: {
              video: {
                atomic: { fontFamily: { primary: fontId } },
                semantic: {
                  text: {
                    graphic: {
                      data: {
                        family: "$atomic.fontFamily.primary",
                        weight,
                        lineHeight: 1.5,
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
      overrideIds: [],
    }),
  );
}

function _makeStyle({
  fontId,
  weight,
  fontSize,
  options,
}: Readonly<{
  fontId: "figtreeStudio" | "inter" | "jetbrainsMono";
  weight: "400" | "500" | "600" | "700";
  fontSize: number;
  options?: Readonly<{ tracking?: number; figures?: "normal" | "tabular" }>;
}>): TextStyle {
  const theme = _makeCuratedTheme({ fontId, weight });
  const resolved = getTextStyleFromTypeStyle({
    role: {
      ...theme.semantic.text.graphic.data,
      letterSpacing: (options?.tracking ?? 0) / fontSize,
      fontVariantNumeric:
        options?.figures === "tabular" ? "tabular-nums" : "normal",
    },
    sizePx: fontSize,
    defaultLineHeight: 1.3,
  });
  assert.ok(resolved.ok && resolved.value.profile === "generic");
  return resolved.value;
}

test("measures curated faces and weights 400 vs 700 identically to getTextRunFromText", () => {
  const cases = [
    ["'Avandar Grove'", "figtreeStudio", "400"],
    ["'Avandar Grove'", "figtreeStudio", "700"],
    ["'Avandar Screen'", "inter", "400"],
    ["'Avandar Screen'", "inter", "700"],
    ["'Avandar Circuit'", "jetbrainsMono", "400"],
    ["'Avandar Circuit'", "jetbrainsMono", "700"],
  ] as const;
  cases.forEach(([fontFamily, fontId, weight]) => {
    const style = _makeStyle({ fontId, weight, fontSize: 16 });
    const run = getTextRunFromText({ text: "Sample 0189", style });
    assert.ok(run.ok);
    const width = SvgTextWidth.fromText({
      text: "Sample 0189",
      fontSize: 16,
      fontFamily,
      fontWeight: Number(weight),
    });
    assert.equal(width, run.value.advance);
  });
  const lightFigtree = SvgTextWidth.fromText({
    text: "WWWWWW",
    fontSize: 16,
    fontFamily: "'Avandar Grove'",
    fontWeight: 400,
  });
  const boldFigtree = SvgTextWidth.fromText({
    text: "WWWWWW",
    fontSize: 16,
    fontFamily: "'Avandar Grove'",
    fontWeight: 700,
  });
  assert.ok(boldFigtree > lightFigtree);
});

test("applies positive and negative letterSpacing on curated faces", () => {
  const positiveStyle = _makeStyle({
    fontId: "figtreeStudio",
    weight: "400",
    fontSize: 16,
    options: { tracking: 2 },
  });
  const negativeStyle = _makeStyle({
    fontId: "figtreeStudio",
    weight: "400",
    fontSize: 16,
    options: {
      tracking: -1,
    },
  });
  const posRun = getTextRunFromText({ text: "ABCD", style: positiveStyle });
  const negRun = getTextRunFromText({ text: "ABCD", style: negativeStyle });
  assert.ok(posRun.ok && negRun.ok);
  assert.equal(
    SvgTextWidth.fromText({
      text: "ABCD",
      fontSize: 16,
      fontFamily: "'Avandar Grove'",
      fontWeight: 400,
      letterSpacing: 2,
    }),
    posRun.value.advance,
  );
  assert.equal(
    SvgTextWidth.fromText({
      text: "ABCD",
      fontSize: 16,
      fontFamily: "'Avandar Grove'",
      fontWeight: 400,
      letterSpacing: -1,
    }),
    negRun.value.advance,
  );
});

test("applies tabular-nums and tnum feature settings on curated faces", () => {
  const base = {
    fontSize: 16,
    fontFamily: "'Avandar Grove'",
    fontWeight: 400,
  };
  const tabularOnes = SvgTextWidth.fromText({
    ...base,
    text: "1111",
    fontVariantNumeric: "tabular-nums",
  });
  const tabularEights = SvgTextWidth.fromText({
    ...base,
    text: "8888",
    fontVariantNumeric: "tabular-nums",
  });
  const proportionalOnes = SvgTextWidth.fromText({
    ...base,
    text: "1111",
    fontVariantNumeric: "normal",
  });
  assert.equal(tabularOnes, tabularEights);
  assert.ok(proportionalOnes < tabularOnes);
  assert.equal(
    SvgTextWidth.fromText({
      ...base,
      text: "1111",
      fontFeatureSettings: '"kern" 0, "tnum" 1',
    }),
    tabularEights,
  );
});

test("measures decomposed NFD text to the same width as precomposed NFC text", () => {
  const decomposed = SvgTextWidth.fromText({
    text: "Cafe\u0301",
    fontSize: 16,
    fontFamily: "'Avandar Screen'",
    fontWeight: 600,
  });
  const precomposed = SvgTextWidth.fromText({
    text: "Café",
    fontSize: 16,
    fontFamily: "'Avandar Screen'",
    fontWeight: 600,
  });
  assert.equal(decomposed, precomposed);
});

test("measures explicit style and theme inputs identically to getTextRunFromText", () => {
  const style = _makeStyle({
    fontId: "inter",
    weight: "600",
    fontSize: 18,
    options: { tracking: 0.5 },
  });
  const run = getTextRunFromText({ text: "Metrics ✓", style });
  assert.ok(run.ok);
  assert.equal(
    SvgTextWidth.fromText({ text: "Metrics ✓", fontSize: 18, style }),
    run.value.advance,
  );
  const theme = _makeCuratedTheme({ fontId: "jetbrainsMono", weight: "500" });
  const monoStyle = _makeStyle({
    fontId: "jetbrainsMono",
    weight: "500",
    fontSize: 14,
  });
  const monoRun = getTextRunFromText({ text: "code 01", style: monoStyle });
  assert.ok(monoRun.ok);
  assert.equal(
    SvgTextWidth.fromText({ text: "code 01", fontSize: 14, theme }),
    monoRun.value.advance,
  );
});

test("measures curated symbol fallback glyphs to positive width", () => {
  const symbolWidth = SvgTextWidth.fromText({
    text: "✓",
    fontSize: 16,
    fontFamily: "'Avandar Symbols'",
    fontWeight: 400,
  });
  assert.ok(symbolWidth > 0);
});

test("rejects unsupported curated weight explicitly and preserves Classic fallback widths", () => {
  assert.throws(() => {
    return SvgTextWidth.fromText({
      text: "Label",
      fontSize: 16,
      fontFamily: "'Avandar Grove'",
      fontWeight: 650,
    });
  }, /Unsupported curated font/);
  assert.equal(
    SvgTextWidth.fromText({
      text: "W@",
      fontSize: 16,
      fontFamily: "Arial, sans-serif",
      fontWeight: 700,
    }),
    33,
  );
  assert.equal(SvgTextWidth.fromText({ text: "W@", fontSize: 16 }), 33);
  assert.equal(SvgTextWidth.fromText({ text: "🔬", fontSize: 12 }), 14);
  assert.equal(SvgTextWidth.fromText({ text: "👩‍🔬", fontSize: 12 }), 28);
});
