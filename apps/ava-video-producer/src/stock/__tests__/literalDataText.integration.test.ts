/** Literal markers share actual source geometry between preflight and SVG. */
import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { yamlPlugin } from "../../../scripts/yaml/yamlPlugin";
import { getLiteralSegmentsFromText } from "../../textMetrics/literalDataText/getLiteralSegmentsFromText";
import { getLiteralTextRunFromText } from "../../textMetrics/literalDataText/getLiteralTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  CURATED_FONT_INSTANCES,
  getFallbacksFromFontInstance,
} from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getLiteralDataTextSlot } from "../primitives/LiteralDataText/getLiteralDataTextSlot";
import { LiteralDataText } from "../primitives/LiteralDataText/LiteralDataText";
import type { TextStyle } from "../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

function _source(fontId = "figtreeStudio") {
  return getScopedVideoThemeSource({
    outer: DEFAULT_VIDEO_THEME_SOURCE,
    inner: {
      patches: [
        {
          lineHeights: { md: "2" },
          other: {
            video: {
              atomic: {
                fontFamily: { primary: fontId },
                fontWeight: { literal: 700 },
                letterSpacing: { literal: 0.02 },
              },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      family: "$atomic.fontFamily.primary",
                      weight: "$atomic.fontWeight.literal",
                      letterSpacing: "$atomic.letterSpacing.literal",
                      numeric: "tabular-nums",
                      transform: "uppercase",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}
function _slot(text: string, source = _source()): SingleLineTextSlot {
  const role =
    makeResolvedVideoThemeFromSource(source).semantic.text.graphic.data;
  return {
    item: "literal-test",
    slotId: "value",
    fieldPath: ["rows", 0, "value"],
    tokenPath: "text.graphic.data",
    policy: "single-line",
    displayPolicy: "literal-data",
    classicValidation: { policy: "unbounded" },
    text,
    role,
    fontSize: role.fontSize,
    x: 20,
    y: 30,
    width: 900,
    availableBounds: { x: 0, y: 0, width: 960, height: 600 },
  };
}
function _render(
  value: string,
  slotContext?: SingleLineTextSlot,
  source = _source(),
) {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(LiteralDataText, {
        value,
        x: 20,
        y: 30,
        slotContext,
      }),
    }),
  );
}
test("literal preflight substitutes controls before single-line validation and retains raw source ranges", () => {
  const value = "a e\u0301\r\n\t\u00a0";
  const result = getStockTextLayoutFromSlot(_slot(value));
  assert.equal(result.ok, true, JSON.stringify(result));
  if (!result.ok || result.value.profile !== "generic") {
    return;
  }
  const layout = result.value.layout,
    run = layout.lines[0].run;
  assert.equal(layout.originalText, value);
  assert.equal(run.originalText, value);
  assert.equal(run.text, "a·é␍↵⇥␣");
  assert.equal(run.textTransform, "none");
  assert.deepEqual(
    run.graphemes.map(({ text, start, end }) => {
      return [text, start, end];
    }),
    [
      ["a", 0, 1],
      ["·", 1, 2],
      ["é", 2, 4],
      ["␍", 4, 6],
      ["↵", 4, 6],
      ["⇥", 6, 7],
      ["␣", 7, 8],
    ],
  );
  assert.deepEqual(
    run.graphemes.map(({ source }) => {
      return [source.fontId, source.weight];
    }),
    [
      ["figtreeStudio", 700],
      ["figtreeStudio", 700],
      ["figtreeStudio", 700],
      ["controlSymbols", 400],
      ["symbols", 400],
      ["symbols", 400],
      ["symbols", 400],
    ],
  );
  assert.equal(result.value.style.tracking, 0.24);
  assert.equal(run.figures, "tabular");
});
test("generic literal drawing positions marker sources and retains exact raw accessible source", () => {
  const value = "a e\u0301\r\n\t",
    markup = _render(value, _slot(value));
  assert.ok(markup.includes(`aria-label="${value}"`));
  assert.ok(markup.includes(`data-literal-value="${value}"`));
  assert.match(markup, /data-text-slot="value"/);
  assert.match(markup, /font-family="&#x27;Avandar Control Symbols&#x27;"/);
  assert.match(markup, /letter-spacing="0"/);
  assert.match(markup, />a<\/tspan>/);
  assert.doesNotMatch(markup, /text-decoration="underline"/);
  assert.equal((markup.match(/data-literal-underline/g) ?? []).length, 4);
});
test("marker underline ink participates in exact anchored bounds", () => {
  const slot = _slot(" ", _source("inter")),
    accepted = getStockTextLayoutFromSlot(slot);
  assert.equal(accepted.ok, true, JSON.stringify(accepted));
  if (!accepted.ok || accepted.value.profile !== "generic") {
    return;
  }
  const run = accepted.value.layout.lines[0].run;
  assert.equal(run.inkBounds?.yMax, (513 / 2048) * 12);
  const exactBottom = slot.y + (513 / 2048) * 12;
  const rejected = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: { x: 0, y: 0, width: 960, height: exactBottom - 0.001 },
  });
  assert.equal(rejected.ok, false);
  if (rejected.ok) {
    return;
  }
  assert.equal(rejected.issues[0].reason, "height-overflow");
  assert.equal(rejected.issues[0].field, "availableBounds");
  assert.equal(rejected.issues[0].item, "literal-test");
  assert.deepEqual(rejected.issues[0].fieldPath, ["rows", 0, "value"]);
});
test("literal checked context rejects different raw source, geometry, policy, and role", () => {
  const value = "a b",
    slot = _slot(value);
  for (const changed of [
    { ...slot, text: "a·b" },
    { ...slot, x: 21 },
    { ...slot, displayPolicy: undefined },
    { ...slot, role: { ...slot.role, fontWeight: 400 } },
    { ...slot, role: { ...slot.role, textTransform: "none" as const } },
    { ...slot, fontSize: 14 },
  ]) {
    assert.throws(() => {
      return _render(value, changed);
    }, /literal-test\/value: invalid-input slotContext/);
  }
});
test("classic literal preflight keeps historically unbudgeted raw data without a new fit gate", () => {
  const slot = _slot(" \r\n\t".repeat(40), DEFAULT_VIDEO_THEME_SOURCE);
  const result = getStockTextLayoutFromSlot({ ...slot, width: 1, height: 1 });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(
    _render("a b", undefined, DEFAULT_VIDEO_THEME_SOURCE),
    renderToStaticMarkup(
      createElement(LiteralDataText, { value: "a b", x: 20, y: 30 }),
    ),
  );
});

test("literal representation keeps extended graphemes atomic and maps every ECMAScript whitespace marker", () => {
  const value =
    "e\u0301👩‍🔬 \u0301\r\n\t\v\f\u0085\u00a0\u1680\u2000\u2028\u2029\u202f\u205f\u3000\ufeff";
  const segments = getLiteralSegmentsFromText(value);
  assert.deepEqual(
    segments.slice(0, 5).map(({ text, start, end }) => {
      return [text, start, end];
    }),
    [
      ["é", 0, 2],
      ["👩‍🔬", 2, 7],
      ["·́", 7, 9],
      ["␍↵", 9, 11],
      ["⇥", 11, 12],
    ],
  );
  assert.equal(
    segments
      .slice(5)
      .map(({ text }) => {
        return text;
      })
      .join(""),
    "␣␣\u0085␣␣␣␣␣␣␣␣␣",
  );
});
test("every admitted primary weight closes the complete literal marker repertoire without implicit fallback", () => {
  for (const instance of CURATED_FONT_INSTANCES.filter(({ role }) => {
    return role === "primary";
  })) {
    const style: TextStyle = {
      profile: "generic",
      font: instance.font,
      metricsSha256: instance.metricsSha256,
      fallbacks: getFallbacksFromFontInstance(instance),
      fontSize: 20,
      lineHeight: 40,
      tracking: 1,
      textTransform: "uppercase",
    };
    const result = getLiteralTextRunFromText({ text: " \t\n\r\u00a0", style });
    assert.equal(result.ok, true, JSON.stringify(result));
    if (!result.ok) {
      continue;
    }
    assert.equal(result.value.text, "·⇥↵␍␣");
    assert.equal(result.value.graphemes.length, 5);
    assert.equal(
      result.value.advance,
      result.value.graphemes.reduce((advance, glyph) => {
        return advance + glyph.advance;
      }, 4),
    );
    assert.ok(
      result.value.graphemes.every(({ glyphId }) => {
        return glyphId !== null;
      }),
    );
    assert.ok(result.value.inkBounds && result.value.inkBounds.yMax > 0);
  }
});
test("literal coverage failures retain whole authored ranges and never substitute unsupported data", () => {
  for (const [text, start, end, reason] of [
    ["A👩‍🔬", 1, 6, "unsupported-sequence"],
    ["A \u0301", 1, 3, "unsupported-sequence"],
    ["AЖ", 1, 2, "unsupported-sequence"],
    ["A\u0085", 1, 2, "unsupported-sequence"],
    ["A☃", 1, 2, "missing-glyph"],
  ] as const) {
    const result = getStockTextLayoutFromSlot(_slot(text));
    assert.equal(result.ok, false, text);
    if (result.ok) {
      continue;
    }
    assert.equal(result.issues[0].reason, reason);
    assert.equal(result.issues[0].start, start);
    assert.equal(result.issues[0].end, end);
  }
});
test("literal runs reject absent explicit fallback bindings and bounded-input violations", () => {
  const slot = _slot("a"),
    resolved = getTextStyleFromTypeStyle({
      role: slot.role,
      sizePx: 12,
      defaultLineHeight: 2,
    });
  assert.ok(resolved.ok && resolved.value.profile === "generic");
  const missing = getLiteralTextRunFromText({
    text: "\r\n",
    style: { ...resolved.value, fallbacks: [] },
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.deepEqual(
      missing.issues.map(({ reason, start, end }) => {
        return [reason, start, end];
      }),
      [
        ["missing-glyph", 0, 2],
        ["missing-glyph", 0, 2],
      ],
    );
  }
  const overlength = getLiteralTextRunFromText({
    text: "x".repeat(32769),
    style: resolved.value,
  });
  assert.equal(overlength.ok, false);
  if (!overlength.ok) {
    assert.equal(overlength.issues[0].field, "textLength");
  }
  const expanded = getLiteralTextRunFromText({
    text: "\r\n".repeat(4097),
    style: resolved.value,
  });
  assert.equal(expanded.ok, false);
  if (!expanded.ok) {
    assert.equal(expanded.issues[0].field, "graphemes");
  }
});
test("literal slot helper stays Node-only and preserves caller geometry and role identity", async () => {
  const source = _source(),
    theme = makeResolvedVideoThemeFromSource(source);
  const slot = getLiteralDataTextSlot({
    theme,
    item: "literal-test",
    slotId: "value",
    fieldPath: ["value"],
    text: "a\r\n",
    x: 20,
    y: 30,
    width: 40,
    availableBounds: { x: 20, y: 0, width: 40, height: 60 },
  });
  assert.equal(slot.role, theme.semantic.text.graphic.data);
  assert.equal(slot.role.textTransform, "uppercase");
  assert.equal(slot.text, "a\r\n");
  assert.deepEqual(slot.availableBounds, {
    x: 20,
    y: 0,
    width: 40,
    height: 60,
  });
  assert.ok(getStockTextLayoutFromSlot(slot).ok);
  const bundled = await build({
    entryPoints: [
      "src/stock/primitives/LiteralDataText/getLiteralDataTextSlot.ts",
      "src/stock/contracts/stockTextLayout/getStockTextLayoutFromSlot.ts",
    ],
    outdir: ".temp/literal-node-only",
    bundle: true,
    plugins: [yamlPlugin],
    write: false,
    packages: "external",
    platform: "node",
    format: "esm",
    metafile: true,
    logLevel: "silent",
  });
  assert.deepEqual(
    Object.keys(bundled.metafile!.inputs).filter((name) => {
      return /\.tsx$/.test(name);
    }),
    [],
  );
  assert.deepEqual(
    Object.values(bundled.metafile!.inputs)
      .flatMap(({ imports }) => {
        return imports;
      })
      .filter(({ external, path }) => {
        return (
          external && /^(react|react-dom|remotion|@remotion)(\/|$)/.test(path)
        );
      }),
    [],
  );
});

test("classic literal SVG remains byte exact for controls, combining marks and extended graphemes", () => {
  const value = "a e\u0301\r\n\t👩‍🔬";
  const markup = _render(value, undefined, DEFAULT_VIDEO_THEME_SOURCE);
  assert.equal(
    markup,
    `<text aria-label="${value}" data-literal-value="${value}" x="20" y="30" font-size="12" font-family="Arial, sans-serif" font-weight="400" xml:space="preserve" fill="#edf7f4"><tspan>a</tspan><tspan fill="#f0ba83" text-decoration="underline">·</tspan><tspan>é</tspan><tspan fill="#f0ba83" text-decoration="underline">␍↵</tspan><tspan fill="#f0ba83" text-decoration="underline">⇥</tspan><tspan>👩‍🔬</tspan></text>`,
  );
});
test("literal marker boundaries reject overflow with canonical diagnostics and cannot alias a literal symbol", () => {
  const slot = _slot("\t"),
    result = getStockTextLayoutFromSlot(slot);
  assert.ok(result.ok && result.value.profile === "generic");
  const width = result.value.width;
  assert.ok(getStockTextLayoutFromSlot({ ...slot, width }).ok);
  const overflow = getStockTextLayoutFromSlot({
    ...slot,
    width: width - 1 / 64,
  });
  assert.equal(overflow.ok, false);
  if (!overflow.ok) {
    assert.equal(overflow.issues[0].reason, "word-overflow");
    assert.equal(overflow.issues[0].tokenPath, "text.graphic.data");
    assert.equal(overflow.issues[0].requiredWidth, width);
  }
  assert.throws(() => {
    return _render("\t", { ...slot, width: width - 1 / 64 });
  }, /literal-test\/value: word-overflow/);
  const literal = _render("⇥", _slot("⇥"));
  assert.doesNotMatch(literal, /data-literal-underline/);
  assert.doesNotMatch(literal, /fill="#f0ba83"[^>]*>⇥/);
});

test("literal figures and tracking select actual digit glyphs and positioned marker advances", () => {
  const role = _slot("", _source("inter")).role;
  const resolved = getTextStyleFromTypeStyle({
    role,
    sizePx: 12,
    defaultLineHeight: 2,
  });
  assert.ok(resolved.ok && resolved.value.profile === "generic");
  const normal = getLiteralTextRunFromText({
    text: "1 0",
    style: { ...resolved.value, figures: "normal", tracking: 0 },
  });
  const tabular = getLiteralTextRunFromText({
    text: "1 0",
    style: { ...resolved.value, figures: "tabular", tracking: 2 },
  });
  assert.ok(normal.ok && tabular.ok);
  assert.equal(
    tabular.value.graphemes[0].glyphId,
    resolved.value.font.numericVariants.tabular.glyphs[49].glyphId,
  );
  assert.equal(
    normal.value.graphemes[0].glyphId,
    resolved.value.font.numericVariants.normal.glyphs[49].glyphId,
  );
  assert.notEqual(
    tabular.value.graphemes[0].advance,
    normal.value.graphemes[0].advance,
  );
  assert.equal(
    tabular.value.graphemes[1].x,
    tabular.value.graphemes[0].advance + 2,
  );
  assert.equal(
    tabular.value.graphemes[2].x,
    tabular.value.graphemes[1].x + tabular.value.graphemes[1].advance + 2,
  );
  const invalid = getLiteralTextRunFromText({
    text: "x",
    style: { ...resolved.value, features: { ligatures: true } },
  });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.equal(invalid.issues[0].reason, "unsupported-feature");
  }
});
test("literal display policy leaves ordinary single-line control admission unchanged", () => {
  const result = getStockTextLayoutFromSlot({
    ..._slot("a\nb"),
    displayPolicy: undefined,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].field, "single-line");
  }
  const envelope = getStockTextLayoutFromSlot({
    ..._slot("a"),
    envelopeTexts: ["\r\n\t"],
  });
  assert.ok(envelope.ok, JSON.stringify(envelope));
});
