import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { PdfNearestLabelReview } from "../../PdfNearestLabelReview";
import { pdfNearestLabelReviewContract } from "../../PdfNearestLabelReview.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../PdfNearestLabelReview.fixtures";
import { inputSchema, type Input } from "../../PdfNearestLabelReview.schema";
import type { PresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
/**
 * The shape a marker names: the marked element itself, or the sketch-aware
 * shape inside a marked group.
 */
function _markedShape({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): string {
  const wrapped = markup.match(
    new RegExp(
      `<g [^>]*data-${marker}="[^"]*"[^>]*><(?:line|path|circle|rect|ellipse)\\b[^>]*>`,
    ),
  );
  return wrapped ? wrapped[0] : SvgAttributes.fromMarker({ markup, marker });
}

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: typeof DEFAULT_INPUT }>): string {
  return renderToStaticMarkup(
    createElement(PdfNearestLabelReview, {
      frame,
      input,
      accent: "#9fefca",
      id: "packet26",
    }),
  );
}

/** The copy a frame shows: the result is named once there is one. */
function _getVisibleTexts({
  input: { copy, ...input },
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    ...[copy.context, copy.source, ...(frame >= 104 ? [copy.result] : [])],
    input.figure.text,
    ...input.labels.map(prop("text")),
  ];
}

const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: pdfNearestLabelReviewContract,
  render: _render,
  excludedTextFields: ["id", "reviewedLabelId", "text"],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [52, 105, 150],
} satisfies PresetAssertions<Input>;
/** Shared authored fixtures and renderers for this preset's assertions. */
export const PdfNearestLabelReviewTestState = {
  /** Marked shape used by the PDF nearest label review test assertions. */
  markedShape: _markedShape,
  /** Render used by the PDF nearest label review test assertions. */
  render: _render,
  /** Options used by the PDF nearest label review test assertions. */
  options,
};
