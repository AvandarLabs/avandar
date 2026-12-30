import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { SvgAttributes } from "../../../../tests/helpers/SvgAttributes";
import { ArgumentBridge } from "./ArgumentBridge";
import { argumentBridgeContract as contract } from "./ArgumentBridge.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "./ArgumentBridge.fixtures";
import { inputSchema } from "./ArgumentBridge.schema";
import type { Input } from "./ArgumentBridge.schema";

function _assertRelationshipDecorations(): void {
  ["supports", "requires", "suggests"].forEach((relationship) => {
    const markup = _render({
      frame: 150,
      input: {
        ...DEFAULT_INPUT,
        relationship: relationship as Input["relationship"],
      },
    });
    assert.match(markup, new RegExp(`data-relationship="${relationship}"`));
    if (relationship === "suggests") {
      assert.match(
        _markedShape({ markup, marker: "bridge-deck" }),
        /stroke-dasharray="6 6"/,
      );
    }
    if (relationship === "requires") {
      assert.match(markup, /data-required-brackets=/);
    }
  });
}

function _assertPremiseSupportGeometry(): void {
  [DEFAULT_INPUT, fixtures[2].input].forEach((input) => {
    const held = _render({ frame: 150, input: input });
    assert.equal((held.match(/data-bridge-deck=/g) ?? []).length, 1);
    assert.doesNotMatch(held, /data-premise-join=/);
    assert.equal(
      (held.match(/data-premise=/g) ?? []).length,
      input.premises.length,
    );
    input.premises.forEach(({ id, text }) => {
      assert.ok(held.includes(`data-premise="${id}"`));
      assert.ok(held.includes(`aria-label="${text}"`));
    });
    const rail = _markedShape({ markup: held, marker: "bridge-deck" });
    const [y1, y2] = ["y1", "y2"].map((name) => {
      return SvgAttributes.getNumberFromMarkup({ attributes: rail, name });
    });
    assert.equal(y1, y2);
    assert.match(
      held.slice(held.indexOf('data-conclusion="true"')),
      /^[^>]*opacity="1"><g transform="translate\(0 0\)"/,
    );
  });
}

/**
 * A marker group and the sketch-aware shape it wraps, since the marker sits
 * on the group around the shape.
 */
function _markedShape({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): string {
  const match = markup.match(
    new RegExp(
      `<g [^>]*data-${marker}="[^"]*"[^>]*>(?:<clipPath .*?</clipPath><g [^>]*>)?<(?:line|path|circle|rect|ellipse)\\b[^>]*>`,
    ),
  );
  assert.ok(match, marker);
  return match[0];
}

function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      { viewBox: "0 0 960 600" },
      createElement(ArgumentBridge, {
        frame,
        input,
        accent: "#aabbcc",
        id: "test",
      }),
    ),
  );
}
registerStockPresetAssertions({
  contract,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  render: _render,
  excludedTextFields: ["id", "relationship"],
});

test("every supplied premise builds its own physical support beneath the authored conclusion", () => {
  _assertPremiseSupportGeometry();
  assert.match(
    SvgAttributes.fromMarker({
      markup: _render({ frame: 30 }),
      marker: "connector",
    }),
    /opacity="0"/,
  );
  assert.match(
    SvgAttributes.fromMarker({
      markup: _render({ frame: 150 }),
      marker: "connector",
    }),
    /opacity="1"/,
  );
  assert.equal(
    (_render({ frame: 150 }).match(/data-individual-support=/g) ?? []).length,
    2,
  );
  assert.doesNotMatch(
    _render({
      frame: 150,
      input: { ...DEFAULT_INPUT, showIndividualSupports: false },
    }),
    /data-individual-support=/,
  );
  _assertRelationshipDecorations();
});

test("one rail joins every premise when central supports are hidden", () => {
  const markup = _render({
    frame: 150,
    input: {
      ...fixtures[2].input,
      showIndividualSupports: false,
    },
  });
  const rail = _markedShape({ markup, marker: "bridge-deck" });
  const cards = [
    ...markup.matchAll(/data-premise-card="[^"]+"><rect x="([^"]+)"/g),
  ];
  assert.equal(cards.length, 3);
  assert.match(rail, new RegExp(`x1="${cards[0][1]}"[^>]* x2="920"`));
  assert.doesNotMatch(markup, /data-(?:premise-join|individual-support)=/);
});
