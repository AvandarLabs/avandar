/**
 * Literal preflight, drawing, bounds, checked context, and classic admission.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { LiteralDataText } from "../primitives/LiteralDataText/LiteralDataText";
import {
  literalSlot,
  literalSource,
  renderLiteral,
} from "./literalDataText.fixtures";

test("literal preflight substitutes controls before single-line validation and retains raw source ranges", () => {
  const value = "a é\r\n\t ";
  const result = getStockTextLayoutFromSlot(literalSlot(value));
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
  const value = "a é\r\n\t",
    markup = renderLiteral(value, literalSlot(value));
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
  const slot = literalSlot(" ", literalSource("inter")),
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
    slot = literalSlot(value);
  [
    { ...slot, text: "a·b" },
    { ...slot, x: 21 },
    { ...slot, displayPolicy: undefined },
    { ...slot, role: { ...slot.role, fontWeight: 400 } },
    { ...slot, role: { ...slot.role, textTransform: "none" as const } },
    { ...slot, fontSize: 14 },
  ].forEach((changed) => {
    assert.throws(() => {
      return renderLiteral(value, changed);
    }, /literal-test\/value: invalid-input slotContext/);
  });
});

test("classic literal preflight keeps historically unbudgeted raw data without a new fit gate", () => {
  const slot = literalSlot(" \r\n\t".repeat(40), DEFAULT_VIDEO_THEME_SOURCE);
  const result = getStockTextLayoutFromSlot({ ...slot, width: 1, height: 1 });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(
    renderLiteral("a b", undefined, DEFAULT_VIDEO_THEME_SOURCE),
    renderToStaticMarkup(
      createElement(LiteralDataText, { value: "a b", x: 20, y: 30 }),
    ),
  );
});
