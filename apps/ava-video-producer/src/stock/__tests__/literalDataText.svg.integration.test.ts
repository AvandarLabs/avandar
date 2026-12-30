/**
 * Literal SVG bytes, marker boundaries, numeric figures, and display policy.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getLiteralTextRunFromText } from "../../textMetrics/literalDataText/getLiteralTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  literalSlot,
  literalSource,
  renderLiteral,
} from "./literalDataText.fixtures";

test("classic literal SVG remains byte exact for controls, combining marks and extended graphemes", () => {
  const value = "a e\u0301\r\n\t👩‍🔬";
  const markup = renderLiteral(value, undefined, DEFAULT_VIDEO_THEME_SOURCE);
  assert.equal(
    markup,
    `<text aria-label="${value}" data-literal-value="${value}" x="20" y="30" font-size="12" font-family="Arial, sans-serif" font-weight="400" xml:space="preserve" fill="#edf7f4"><tspan>a</tspan><tspan fill="#f0ba83" text-decoration="underline">·</tspan><tspan>é</tspan><tspan fill="#f0ba83" text-decoration="underline">␍↵</tspan><tspan fill="#f0ba83" text-decoration="underline">⇥</tspan><tspan>👩‍🔬</tspan></text>`,
  );
});

test("literal marker boundaries reject overflow with canonical diagnostics and cannot alias a literal symbol", () => {
  const slot = literalSlot("\t"),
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
    return renderLiteral("\t", { ...slot, width: width - 1 / 64 });
  }, /literal-test\/value: word-overflow/);
  const literal = renderLiteral("⇥", literalSlot("⇥"));
  assert.doesNotMatch(literal, /data-literal-underline/);
  assert.doesNotMatch(literal, /fill="#f0ba83"[^>]*>⇥/);
});

test("literal figures and tracking select actual digit glyphs and positioned marker advances", () => {
  const role = literalSlot("", literalSource("inter")).role;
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
    ...literalSlot("a\nb"),
    displayPolicy: undefined,
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].field, "single-line");
  }
  const envelope = getStockTextLayoutFromSlot({
    ...literalSlot("a"),
    envelopeTexts: ["\r\n\t"],
  });
  assert.ok(envelope.ok, JSON.stringify(envelope));
});
