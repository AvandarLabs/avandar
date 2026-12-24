import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { SvgTextEnvelopes } from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { ChartFocusEdit } from "../ChartFocusEdit";
import { DEFAULT_INPUT } from "../ChartFocusEdit.fixtures";
import { type Input } from "../ChartFocusEdit.schema";

/** Render available to chart focus edit tests. */
function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(ChartFocusEdit, {
        frame,
        input,
        accent: "#aabbcc",
        id: "test",
      }),
    ),
  );
}

/** Text box used when testing chart focus edit. */
type TextBox = {
  x: number;
  y: number;
  width: number;
  top: number;
  bottom: number;
};

/** Context box available to chart focus edit tests. */
function _contextBox(markup: string): TextBox {
  const envelope =
    SvgTextEnvelopes.getTextElementEnvelopesFromFragment(markup)[0];
  assert.ok(envelope);
  return {
    x: envelope.x,
    y: envelope.y,
    width: envelope.width,
    top: envelope.top,
    bottom: envelope.bottom,
  };
}

/** Asserts direct labels clear. */
function _assertDirectLabelsClear({
  markup,
  box,
}: {
  markup: string;
  box: Readonly<TextBox>;
}): void {
  [
    ...markup.matchAll(
      /<g data-category-label="[^"]*" transform="translate\(([^ ]*) ([^)]*)\)">([\s\S]*?)<\/g>/g,
    ),
  ].forEach(([, x, y, copy]) => {
    const label = _contextBox(copy),
      labelX = Number(x) + label.x,
      labelTop = Number(y) + label.top,
      labelBottom = Number(y) + label.bottom;
    assert.ok(
      box.x + box.width < labelX ||
        labelX + label.width < box.x ||
        box.bottom < labelTop ||
        labelBottom < box.top,
    );
  });
}

/** Asserts bars clear. */
function _assertBarsClear({
  bars,
  box,
}: {
  bars: readonly RegExpMatchArray[];
  box: Readonly<TextBox>;
}): void {
  bars.forEach((bar) => {
    const x = SvgAttributes.getNumberFromMarkup({
        attributes: bar[0],
        name: "x",
      }),
      y = SvgAttributes.getNumberFromMarkup({ attributes: bar[0], name: "y" }),
      width = SvgAttributes.getNumberFromMarkup({
        attributes: bar[0],
        name: "width",
      }),
      height = SvgAttributes.getNumberFromMarkup({
        attributes: bar[0],
        name: "height",
      });
    assert.ok(
      box.x + box.width < x ||
        x + width < box.x ||
        box.bottom < y ||
        y + height < box.top,
    );
  });
}

/** Asserts context placement. */
function _assertContextPlacement({
  input,
  frame,
}: {
  input: Input;
  frame: number;
}): void {
  const markup = _render({ frame: frame, input: input });
  const contexts = [
    ...markup.matchAll(/<g data-context="([^"]*)">([\s\S]*?)<\/g>/g),
  ];
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0][1], input.focusId);
  const focused = input.categories.find(({ id }) => {
    return id === input.focusId;
  })!;
  assert.ok(contexts[0][2].includes(`aria-label="${focused.label}"`));
  assert.ok(!contexts[0][2].includes(input.headings.after));
  // The pointer has its full strength from its first frame.
  assert.doesNotMatch(contexts[0][0], /opacity/);
  const box = _contextBox(contexts[0][2]);
  const bars = [...markup.matchAll(/<rect data-chart-bar="([^"]*)"[^>]*>/g)];
  const selected = bars.find((bar) => {
      return bar[1] === input.focusId;
    })![0],
    barX = SvgAttributes.getNumberFromMarkup({
      attributes: selected,
      name: "x",
    }),
    barY = SvgAttributes.getNumberFromMarkup({
      attributes: selected,
      name: "y",
    });
  // The pointer stands between the end of the bar and the name.
  assert.ok(box.x > barX && box.x - barX <= 24);
  assert.ok(box.bottom < barY && barY - box.bottom <= 14);
  _assertDirectLabelsClear({ markup, box });
  _assertBarsClear({ bars, box });
  assert.ok(box.top > 123 && box.bottom < 534);
}
export {
  _render,
  _contextBox,
  _assertDirectLabelsClear,
  _assertBarsClear,
  _assertContextPlacement,
};
export type { TextBox };
