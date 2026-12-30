import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgTextEnvelopes } from "../../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { SpecimenAliquotBalance } from "../../SpecimenAliquotBalance";
import { specimenAliquotBalanceContract } from "../../SpecimenAliquotBalance.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../SpecimenAliquotBalance.fixtures";
import { inputSchema, type Input } from "../../SpecimenAliquotBalance.schema";
import type { PresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";

/** Gets complete painted text bounds from one SVG text element. */
function _getTextBoxFromTextMarkup({
  attributes,
  content,
}: Readonly<{ attributes: string; content: string }>): TextBox {
  const envelope = SvgTextEnvelopes.getTextElementEnvelopesFromMarkup(
    `<text${attributes}>${content}</text>`,
  )[0];
  assert.ok(envelope, "Expected visible SVG text envelope.");
  return {
    content,
    left: envelope.left,
    right: envelope.right,
    top: envelope.top,
    bottom: envelope.bottom,
  };
}

/** Visible content and its complete painted text bounds. */
type TextBox = {
  content: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(SpecimenAliquotBalance, {
        frame,
        input,
        accent: "#9fefca",
        id: "test",
      }),
    ),
  );
}

function _attributes({
  markup,
  attribute,
  value,
}: {
  markup: string;
  attribute: string;
  value: string;
}): string {
  const element = markup.match(/<[^>]+>/g)?.find((tag) => {
    return tag.includes(`${attribute}="${value}"`);
  });
  assert.ok(element, `${attribute}=${value}`);
  return element;
}

function _getVisibleTexts({ input }: Readonly<{ input: Input }>): string[] {
  return [
    input.sceneLabel,
    input.unitLabel,
    input.parent.label,
    ...input.aliquots.map(prop("label")),
    ...Object.values(input.copy),
    ...(input.showLineage
      ? [input.parent.id, ...input.aliquots.map(prop("id"))]
      : []),
  ];
}

const ASSERTIONS = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: specimenAliquotBalanceContract,
  render: _render,
  excludedTextFields: ["id", "householdId", "slotId", "emphasis", "view"],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, 150],
} satisfies PresetAssertions<Input>;

function _getTextBoxes(markup: string) {
  return Array.from(
    markup.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g),
    ([, attributes, content]) => {
      return _getTextBoxFromTextMarkup({ attributes, content });
    },
  );
}
/** Shared authored fixtures and renderers for this preset's assertions. */
export const SpecimenAliquotBalanceTestState = {
  /** Render used by the specimen aliquot balance test assertions. */
  render: _render,
  /** Attributes used by the specimen aliquot balance test assertions. */
  attributes: _attributes,
  /** Assertions used by the specimen aliquot balance test assertions. */
  ASSERTIONS,
  /** Returns text boxes. */
  getTextBoxes: _getTextBoxes,
};
