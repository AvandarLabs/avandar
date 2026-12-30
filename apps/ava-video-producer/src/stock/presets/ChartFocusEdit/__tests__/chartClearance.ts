import assert from "node:assert/strict";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getUnion,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Input } from "../ChartFocusEdit.schema";
import type { ChartFrame } from "./chartStage";

const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

/** One drawn frame, what it was drawn from and how a failure names it. */
export type Scene = { drawn: ChartFrame; input: Input; name: string };

/** The box around one of the chart's upright rules. */
export function getRule({
  drawn,
  rule,
}: Readonly<{ drawn: ChartFrame; rule: string }>): Box {
  const found = getUnion(
    drawn.ink.filter(({ data }) => {
      return data["data-rule"] === rule;
    }),
  );
  assert.ok(found, `There is no ${rule} rule`);
  return found;
}

/** Names a piece of paint and its box in a failure. */
function _describe(piece: Readonly<Box & { label?: string }>): string {
  const { left, top, right, bottom } = piece;
  const box = [left, top, right, bottom].map((edge) => {
    return edge.toFixed(1);
  });
  const name = piece.label ?? JSON.stringify((piece as Partial<Ink>).data);
  return `${name} at ${box.join(" ")}`;
}

/** No line of a wrapped label reaches into the next one. */
function _assertLinesStandFree({
  text,
  name,
}: Readonly<{ text: DrawnText; name: string }>): void {
  const lines = text.lines.map((line) => {
    return getLetterBoxFromDrawnText({
      ...text,
      ...line,
      label: line.text ?? "",
      text: line.text ?? "",
      lines: [line],
    });
  });
  lines.slice(1).forEach(({ top }, index) => {
    const { bottom } = lines[index];
    assert.ok(
      bottom <= top,
      `${name}: lines of ${text.label} overlap by ${bottom - top}`,
    );
  });
}

/** No word or number leaves the picture or meets a line, bar or other text. */
export function assertTextsStandFree({ drawn, name }: Readonly<Scene>): void {
  const letters = drawn.texts
    .filter(({ label }) => {
      return label !== "";
    })
    .map((text) => {
      return { ...getLetterBoxFromDrawnText(text), label: text.label };
    });
  drawn.texts.forEach((text) => {
    _assertLinesStandFree({ text, name });
  });
  letters.forEach((text, index) => {
    assert.ok(
      isInside(text, STAGE),
      `${name}: ${_describe(text)} leaves the stage`,
    );
    letters.slice(index + 1).forEach((other) => {
      assert.ok(
        !isOverlapping(text, other),
        `${name}: ${_describe(text)} on ${_describe(other)}`,
      );
    });
    drawn.ink.forEach((piece) => {
      assert.ok(
        !isOverlapping(text, piece),
        `${name}: ${_describe(text)} on ${_describe(piece)}`,
      );
    });
  });
  drawn.ink.forEach((piece) => {
    assert.ok(
      isInside(piece, STAGE),
      `${name}: ${_describe(piece)} leaves the stage`,
    );
  });
}

/** Names end just before zero and numbers start just after their bars. */
export function assertTextsStandAtBars({
  drawn,
  input,
  name,
}: Readonly<Scene>): void {
  drawn.names.forEach(({ id, right }) => {
    const gap = drawn.bars.get(id)!.left - right;
    assert.ok(gap >= 6 && gap <= 12, `${name}: ${id} is ${gap} before zero`);
  });
  drawn.numbers.forEach(({ id, left }) => {
    const gap = left - drawn.bars.get(id)!.right;
    assert.ok(gap >= 6 && gap <= 12, `${name}: ${id} is ${gap} past its bar`);
  });
  const named = input.categories.filter(({ label }) => {
    return label !== "";
  });
  assert.equal(drawn.names.length, named.length, `${name}: names`);
  assert.equal(
    drawn.numbers.length,
    input.showValueLabels ? input.categories.length : 0,
    `${name}: numbers`,
  );
}
