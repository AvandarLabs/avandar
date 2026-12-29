import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PdfGridReconstruction } from "../../PdfGridReconstruction";
import { pdfGridReconstructionContract } from "../../PdfGridReconstruction.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../PdfGridReconstruction.fixtures";
import { inputSchema, type Input } from "../../PdfGridReconstruction.schema";
import type { PresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>): string {
  return renderToStaticMarkup(
    createElement(PdfGridReconstruction, {
      frame,
      input,
      accent: "#9fefca",
      id: "packet26",
    }),
  );
}

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.copy.context,
    input.copy.source,
    ...(frame >= 106 ? [input.copy.result] : []),
    input.evidenceLabel,
    ...input.grid.columnLabels,
    ...input.grid.rows.flat(),
  ];
}

const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: pdfGridReconstructionContract,
  render: _render,
  excludedTextFields: ["signal", "rows"],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [52, 105, 150],
} satisfies PresetAssertions<Input>;

/** Shared authored fixtures and renderers for this preset's assertions. */
export const PdfGridReconstructionTestState = {
  /** Render used by the PDF grid reconstruction test assertions. */
  render: _render,
  /** Options used by the PDF grid reconstruction test assertions. */
  options,
};
