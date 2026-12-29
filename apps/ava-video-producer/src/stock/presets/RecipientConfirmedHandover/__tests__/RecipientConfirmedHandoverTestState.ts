import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RecipientConfirmedHandover } from "../RecipientConfirmedHandover";
import { type Input } from "../RecipientConfirmedHandover.schema";

/** Inputs consumed by the corresponding rendered assertions. */
export type AssertRecipientIndicatesPullsReleasesHandOptions = {
  hand: RegExpMatchArray;
  item: RegExpExecArray;
  frame: number;
  input: Readonly<Input>;
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert receipt quantities equal completed item. */
export type AssertReceiptQuantitiesEqualCompletedItemOptions = {
  item: Readonly<Input["contents"][number]>;
  objects: Readonly<RegExpExecArray[]>;
  markup: string;
  frame: number;
};

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return _joinMarkedShapes(
    renderToStaticMarkup(
      createElement(RecipientConfirmedHandover, {
        frame,
        input,
        accent: "#9fefca",
        id: "test",
      }),
    ),
  );
}

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.scenarioCaption,
    ...Object.values(input.participantLabels),
    input.receiptLabels.heading,
    input.receiptLabels.selected,
    frame >= 93 ? input.receiptLabels.retained : input.receiptLabels.offered,
    ...(frame >= 112 ? [input.receiptLabels.acknowledgement] : []),
    ...(frame >= 128
      ? [input.receiptLabels.teamCopy, input.receiptLabels.recipientCopy]
      : []),
    ...input.contents.map(prop("label")),
    ...(frame >= 112 && input.acknowledgementMark === "initials"
      ? [input.initialsText]
      : []),
  ];
}

const EXCLUDED_TEXT_FIELDS: string[] = [
  "id",
  "symbol",
  "acknowledgementMark",
  "initialsText",
];

function _getUnitCoordinate({
  attributes,
  axis,
}: Readonly<{ attributes: string; axis: "x" | "y" }>): number {
  const transform = attributes.match(
    /transform="translate\(([^ ]+) ([^)]+)\)"/,
  );
  assert.ok(transform);
  return Number(transform[axis === "x" ? 1 : 2]);
}

/**
 * Rendered markup with each marked sketch-aware shape read as one element.
 * `SketchedShape` draws its plain shape inside a group that carries the
 * shape's markers (`data-*`, `aria-label`, `transform`), so the group's
 * attributes move onto the shape these assertions read.
 */
function _joinMarkedShapes(markup: string): string {
  return markup.replace(
    /<g((?:\s+(?:data-[\w-]+|aria-label|transform)="[^"]*")+)><(path|line|circle|rect|ellipse)\b([^>]*)><\/\2><\/g>/g,
    "<$2$1$3></$2>",
  );
}
/** Shared authored fixtures and renderers for this preset's assertions. */
export const RecipientConfirmedHandoverTestState = {
  /** Render used by the recipient confirmed handover test assertions. */
  render: _render,
  /** Returns visible texts. */
  getVisibleTexts: _getVisibleTexts,
  /**
   * Excluded text fields used by the recipient confirmed handover test
   * assertions.
   */
  EXCLUDED_TEXT_FIELDS,
  /** Returns unit coordinate. */
  getUnitCoordinate: _getUnitCoordinate,
};
