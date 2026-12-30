import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { isInside } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  ProseSemanticRoles,
  type ProseSemanticRole,
} from "../ProseSemanticRoles";
import {
  getCard,
  getCardTexts,
  LEDGER_INPUTS,
  ledgerStage,
  makeValuesInput,
} from "./ledgerStage";
import type { Input } from "../ProseMeasurementLedger.schema";

const THEMES = ["classic", "avandar", "figtree-studio", "inter-studio"];
const SHORT: Record<ProseSemanticRole, string> = {
  subject: "West site",
  metric: "received",
  qualifier: "about",
  value: "12",
  unit: "crates",
  period: "in week 2",
};
const LONG_WORDS = [
  "approximately",
  "refrigerated boxes",
  "kilowatt-hours",
  "telecommunications",
  "internationalization",
];
const WORD_ROLES = ProseSemanticRoles.values.filter((role) => {
  return role !== "value";
});

/** The pieces of the values that are drawn as less than a word of theirs. */
function _listBrokenWords({
  input,
  themeName,
}: Readonly<{ input: Input; themeName: string }>): string[] {
  const markup = ledgerStage.drawShot({ frame: 150, input, themeName });
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  return input.fragments.flatMap(({ text, contentStart, contentEnd }) => {
    const value = text.slice(contentStart, contentEnd).trim();
    const words = value.split(/\s+/u);
    const drawn = texts.filter(({ label }) => {
      return label === value;
    });
    assert.ok(drawn.length > 0, `${themeName} ${value}`);
    return drawn
      .flatMap(({ lines }) => {
        return lines.flatMap((line) => {
          return (line.text ?? "").trim().split(/\s+/u);
        });
      })
      .filter((piece) => {
        return !words.includes(piece);
      });
  });
}

/** Words are whole, on their own card and clear of every other word. */
function _assertWhole(input: Readonly<Input>): void {
  THEMES.forEach((themeName) => {
    const shot = { frame: 150, input, themeName };
    const where = `${themeName} ${input.fragments
      .map(({ text }) => {
        return text;
      })
      .join("")}`;
    assert.deepEqual(_listBrokenWords({ input, themeName }), [], where);
    const markup = ledgerStage.drawShot(shot);
    assert.deepEqual(listWordClashes({ markup }), [], where);
    ProseSemanticRoles.values.forEach((role) => {
      const card = getCard({ ...shot, role })!;
      const texts = getCardTexts({ ...shot, role });
      assert.equal(texts.length, 2, `${where} ${role}`);
      texts.forEach((text) => {
        assert.ok(isInside(text, card), `${where} ${text.label}`);
      });
    });
  });
}

WORD_ROLES.forEach((role) => {
  test(`a long word is not broken: ${role}`, () => {
    LONG_WORDS.forEach((word) => {
      _assertWhole(makeValuesInput({ ...SHORT, [role]: word }));
    });
  });
});

test("long words in every field at once are not broken", () => {
  _assertWhole(LEDGER_INPUTS.longWords);
  _assertWhole(
    makeValuesInput({
      subject: "Telecommunications",
      metric: "disproportionately",
      qualifier: "characteristically",
      value: "12",
      unit: "misunderstandings",
      period: "photosynthetically",
    }),
  );
});

test("a long number stays in one piece beside long words", () => {
  _assertWhole(
    makeValuesInput({
      ...SHORT,
      qualifier: "approximately",
      value: "-123456789.012345678",
      unit: "refrigerated boxes",
    }),
  );
});

test("columns only move for words that need it", () => {
  const roomy = getCard({ frame: 150, role: "value" })!;
  const input = makeValuesInput(SHORT);
  assert.deepEqual(getCard({ frame: 150, input, role: "value" }), roomy);
});
