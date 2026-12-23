/**
 * Literal repertoire, coverage failures, fallbacks, and the Node-only slot
 * helper.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { yamlPlugin } from "../../../scripts/yaml/yamlPlugin";
import { getLiteralSegmentsFromText } from "../../textMetrics/literalDataText/getLiteralSegmentsFromText";
import { getLiteralTextRunFromText } from "../../textMetrics/literalDataText/getLiteralTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { CuratedFontInstances } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getLiteralDataTextSlot } from "../primitives/LiteralDataText/getLiteralDataTextSlot";
import { literalSlot, literalSource } from "./literalDataText.fixtures";
import type { TextStyle } from "../../textMetrics/textMetrics.types";

test("literal representation keeps extended graphemes atomic and maps every ECMAScript whitespace marker", () => {
  const value = "é👩‍🔬 ́\r\n\t\v\f\u0085       　﻿";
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
  CuratedFontInstances.all
    .filter(({ role }) => {
      return role === "primary";
    })
    .forEach((instance) => {
      const style: TextStyle = {
        profile: "generic",
        font: instance.font,
        metricsSha256: instance.metricsSha256,
        fallbacks: CuratedFontInstances.getFallbacks(instance),
        fontSize: 20,
        lineHeight: 40,
        tracking: 1,
        textTransform: "uppercase",
      };
      const result = getLiteralTextRunFromText({
        text: " \t\n\r ",
        style,
      });
      assert.equal(result.ok, true, JSON.stringify(result));
      if (!result.ok) {
        return;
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
          return glyphId !== undefined;
        }),
      );
      assert.ok(result.value.inkBounds && result.value.inkBounds.yMax > 0);
    });
});

test("literal coverage failures retain whole authored ranges and never substitute unsupported data", () => {
  (
    [
      ["A👩‍🔬", 1, 6, "unsupported-sequence"],
      ["A ́", 1, 3, "unsupported-sequence"],
      ["AЖ", 1, 2, "unsupported-sequence"],
      ["A\u0085", 1, 2, "unsupported-sequence"],
      ["A☃", 1, 2, "missing-glyph"],
    ] as const
  ).forEach(([text, start, end, reason]) => {
    const result = getStockTextLayoutFromSlot(literalSlot(text));
    assert.equal(result.ok, false, text);
    if (result.ok) {
      return;
    }
    assert.equal(result.issues[0].reason, reason);
    assert.equal(result.issues[0].start, start);
    assert.equal(result.issues[0].end, end);
  });
});

test("literal runs reject absent explicit fallback bindings and bounded-input violations", () => {
  const slot = literalSlot("a"),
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
  const source = literalSource(),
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
