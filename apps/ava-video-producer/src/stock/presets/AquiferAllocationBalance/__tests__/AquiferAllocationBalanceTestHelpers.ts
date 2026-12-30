/** Emitted geometry protects the authored accounting and identity semantics. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { SvgTextEnvelopes } from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { AquiferAllocationBalance } from ".././AquiferAllocationBalance";
import { aquiferAllocationBalanceContract as contract } from ".././AquiferAllocationBalance.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from ".././AquiferAllocationBalance.fixtures";
import { inputSchema } from ".././AquiferAllocationBalance.schema";
import type { PresetAssertions } from "../../../../../tests/helpers/registerStockPresetAssertions";
import type { Input } from ".././AquiferAllocationBalance.schema";

/** Render available to aquifer allocation balance tests. */
function _render({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      null,
      createElement(AquiferAllocationBalance, {
        frame,
        accent: "#74e0bd",
        id: "test",
        input,
      }),
    ),
  );
}

/** Returns visible texts. */
function _getVisibleTexts({ input }: Readonly<{ input: Input }>): string[] {
  return [
    ...Object.values(input.boundary),
    ...Object.values(input.decision),
    ...Object.entries(input.copy)
      .filter(([key]) => {
        return key !== "unallocated" || input.showUnallocatedRequest;
      })
      .map(([, value]) => {
        return value;
      }),
  ];
}

/** Assertions available to aquifer allocation balance tests. */
const assertions = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract,
  render: _render,
  excludedTextFields: [
    "id",
    "cellId",
    "fromPatchId",
    "toPatchId",
    "learnerId",
    "state",
    "orientation",
    "context",
    "stage",
    "deskLayout",
  ],
  getVisibleTexts: _getVisibleTexts,
} satisfies PresetAssertions<Input>;

/** Bounds used when testing aquifer allocation balance. */
type Bounds = { left: number; right: number; top: number; bottom: number };

/** Asserts separate. */
function _assertSeparate({
  first,
  second,
}: {
  first: Bounds;
  second: Bounds;
}): void {
  assert.ok(
    first.right <= second.left + 1e-9 ||
      second.right <= first.left + 1e-9 ||
      first.bottom <= second.top + 1e-9 ||
      second.bottom <= first.top + 1e-9,
    `Overlapping ownership envelopes: ${JSON.stringify({ first, second })}`,
  );
}

/** Returns circle bounds. */
function _getCircleBounds(circle: string): Bounds {
  const radius =
    SvgAttributes.getNumberFromMarkup({ attributes: circle, name: "r" }) +
    SvgAttributes.getNumberFromMarkup({
      attributes: circle,
      name: "stroke-width",
    }) /
      2;
  const x = SvgAttributes.getNumberFromMarkup({
      attributes: circle,
      name: "cx",
    }),
    y = SvgAttributes.getNumberFromMarkup({ attributes: circle, name: "cy" });
  return {
    left: x - radius,
    right: x + radius,
    top: y - radius,
    bottom: y + radius,
  };
}

/** Returns text bounds. */
function _getTextBounds(markup: string): Bounds[] {
  return SvgTextEnvelopes.getTextElementEnvelopesFromFragment(markup).flatMap(
    (envelope) => {
      return envelope.lines.map(({ left, right, top, bottom }) => {
        return { left, right, top, bottom };
      });
    },
  );
}

/** Returns ownership group. */
function _getOwnershipGroup({
  markup,
  marker,
  owner,
}: {
  markup: string;
  marker: string;
  owner: string;
}): string {
  const group = markup.match(
    new RegExp(`<g data-${marker}="${owner}">(.*?)</g>`),
  );
  assert.ok(group, `Visible ${marker} is missing for ${owner}`);
  return group[1];
}
/** The texts of one group in reading order. */
function _getLabels(markup: string): string[] {
  return Array.from(
    markup.matchAll(/<text aria-label="([^"]*)"/g),
    ([, text]) => {
      return text;
    },
  );
}

/** Asserts that a flow has its number, its name and its amount. */
function _assertOwner({
  markup,
  owner,
  number,
  texts,
}: Readonly<{
  markup: string;
  owner: string;
  number: number;
  /** The name, and the amount with its unit once it is known. */
  texts: readonly string[];
}>): void {
  const local = _getOwnershipGroup({ markup, marker: "flow-ownership", owner });
  const budget = _getOwnershipGroup({ markup, marker: "budget-term", owner });
  assert.deepEqual(_getLabels(budget), texts);
  assert.match(local, new RegExp(`<tspan[^>]*>${number}</tspan>`));
  const circle = SvgAttributes.fromMarker({
    markup: local,
    marker: "ownership-key",
  });
  assert.notEqual(circle.match(/fill="([^"]*)"/)?.[1], "none");
  const badge = _getCircleBounds(circle);
  const [inside] = _getTextBounds(local);
  assert.ok(inside.left > badge.left && inside.right < badge.right);
  assert.ok(inside.top > badge.top && inside.bottom < badge.bottom);
  _getTextBounds(budget).forEach((bounds) => {
    _assertSeparate({ first: badge, second: bounds });
  });
}

/** Asserts the name, the number and the amount of one part of the request. */
function _assertRequestTerm({
  markup,
  owner,
  texts,
}: Readonly<{
  markup: string;
  owner: string;
  texts: readonly string[];
}>): void {
  const term = _getOwnershipGroup({ markup, marker: "request-term", owner });
  assert.deepEqual(_getLabels(term), texts);
}

/** Asserts that a guide, its flow and its number share one straight way. */
function _assertRouteOwnership({
  markup,
  owner,
}: {
  markup: string;
  owner: string;
}): void {
  const { bounds, start, end, y } = _getGuideBounds({ markup, owner });
  const circle = SvgAttributes.fromMarker({
    markup: _getOwnershipGroup({ markup, marker: "flow-ownership", owner }),
    marker: "ownership-key",
  });
  const [keyX, keyY] = ["cx", "cy"].map((name) => {
    return SvgAttributes.getNumberFromMarkup({ attributes: circle, name });
  });
  const outerX = owner === "recharge" ? start : end;
  assert.ok(Math.hypot(keyX - outerX, keyY - y) <= 20);
  _assertSeparate({ first: _getCircleBounds(circle), second: bounds });
  _getTextBounds(markup).forEach((text) => {
    return _assertSeparate({ first: text, second: bounds });
  });
  const flow = markup.match(
    new RegExp(`<g data-flow="${owner}"><path d="M([\\d.]+) ([\\d.]+) H`),
  );
  if (flow) {
    assert.deepEqual([Number(flow[1]), Number(flow[2])], [start, y]);
  }
}

/** Asserts ownership clearance. */
function _assertOwnershipClearance(markup: string): void {
  const texts = _getTextBounds(markup);
  texts.forEach((text, index) => {
    return texts.slice(index + 1).forEach((other) => {
      return _assertSeparate({ first: text, second: other });
    });
  });
  const badges = Array.from(
    markup.matchAll(/<circle[^>]*data-ownership-key[^>]*>/g),
    ([circle]) => {
      return _getCircleBounds(circle);
    },
  );
  const rectangles = _getAquiferRectangleBounds(markup);
  badges.forEach((badge, index) => {
    badges.slice(index + 1).forEach((other) => {
      return _assertSeparate({ first: badge, second: other });
    });
    rectangles.forEach((rectangle) => {
      return _assertSeparate({ first: badge, second: rectangle });
    });
    texts
      .filter((text) => {
        return !(
          text.left > badge.left &&
          text.right < badge.right &&
          text.top > badge.top &&
          text.bottom < badge.bottom
        );
      })
      .forEach((text) => {
        return _assertSeparate({ first: badge, second: text });
      });
  });
}
export {
  _render,
  _getVisibleTexts,
  assertions,
  _assertSeparate,
  _getCircleBounds,
  _getTextBounds,
  _getOwnershipGroup,
  _assertOwner,
  _assertRequestTerm,
  _assertRouteOwnership,
  _assertOwnershipClearance,
};
export type { Bounds };

/** The widest line that is painted along a guide. */
const FLOW_WIDTH = 9;

/** Reads where a guide runs, and the room of the water that follows it. */
function _getGuideBounds({
  markup,
  owner,
}: Readonly<{ markup: string; owner: string }>): {
  bounds: Bounds;
  start: number;
  end: number;
  y: number;
} {
  const guide = markup.match(
    new RegExp(
      `<g data-flow-guide="${owner}"><path d="M([\\d.]+) ([\\d.]+) H([\\d.]+)"`,
    ),
  );
  assert.ok(guide, "A flow of zero retains its keyed route");
  const [start, y, end] = guide.slice(1).map(Number);
  const bounds = {
    left: start,
    right: end,
    top: y - FLOW_WIDTH / 2,
    bottom: y + FLOW_WIDTH / 2,
  };
  return { bounds, start, end, y };
}

/**
 * Reads every emitted rectangle envelope used by ownership assertions. The
 * pane of the request is left out: it is the frame around its numbers.
 */
function _getAquiferRectangleBounds(markup: string): Bounds[] {
  const rectangles = Array.from(markup.matchAll(/<rect[^>]*>/g), ([tag]) => {
    return tag;
  }).filter((tag) => {
    return !tag.includes("data-request-pane");
  });
  return rectangles.map((rectangle) => {
    const stroke = rectangle.includes('stroke="') ? 0.5 : 0;
    const left = SvgAttributes.getNumberFromMarkup({
        attributes: rectangle,
        name: "x",
      }),
      top = SvgAttributes.getNumberFromMarkup({
        attributes: rectangle,
        name: "y",
      });
    return {
      left: left - stroke,
      top: top - stroke,
      right:
        left +
        SvgAttributes.getNumberFromMarkup({
          attributes: rectangle,
          name: "width",
        }) +
        stroke,
      bottom:
        top +
        SvgAttributes.getNumberFromMarkup({
          attributes: rectangle,
          name: "height",
        }) +
        stroke,
    };
  });
}
