import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { SvgTextEnvelopes } from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { MobileClinicRelocation } from ".././MobileClinicRelocation";
import { mobileClinicRelocationContract } from ".././MobileClinicRelocation.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from ".././MobileClinicRelocation.fixtures";
import { inputSchema, type Input } from ".././MobileClinicRelocation.schema";
import type { PresetAssertions } from "../../../../../tests/helpers/registerStockPresetAssertions";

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

/** Render available to mobile clinic relocation tests. */
function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return _joinMarkedShapes(
    renderToStaticMarkup(
      createElement(
        "svg",
        {},
        createElement(MobileClinicRelocation, {
          frame,
          input,
          accent: "#9fefca",
          id: "test",
        }),
      ),
    ),
  );
}

/** Attributes available to mobile clinic relocation tests. */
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

/** Returns visible texts. */
function _getVisibleTexts({ input }: Readonly<{ input: Input }>): string[] {
  return [
    input.sceneLabel,
    ...input.sites.map(({ label }) => {
      return label;
    }),
    ...input.slots.map(({ label }) => {
      return label;
    }),
    ...input.people.map(({ label }) => {
      return label;
    }),
    input.copy.map,
    input.copy.clinic,
    input.copy.people,
    input.copy.booked,
    input.copy.unbooked,
    ...(input.showSlotLedger ? [input.copy.slots, input.copy.open] : []),
  ];
}

/** Assertions available to mobile clinic relocation tests. */
const ASSERTIONS = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: mobileClinicRelocationContract,
  render: _render,
  excludedTextFields: ["id", "householdId", "slotId", "emphasis", "view"],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, 150],
} satisfies PresetAssertions<Input>;

/** The left, right, top, and bottom edges of a painted region. */
type ClearanceBox = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** Returns label line boxes. */
function _getLabelLineBoxes({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>): ClearanceBox[] {
  const envelope = SvgTextEnvelopes.getTextElementEnvelopesFromFragment(
    markup,
  ).find((entry) => {
    return entry.ariaLabel === label;
  });
  assert.ok(envelope, "Complete authored label remains present.");
  assert.equal(envelope.text.replace(/\s/g, ""), label.replace(/\s/g, ""));
  return envelope.lines.map(({ left, right, top, bottom }) => {
    return { left, right, top, bottom };
  });
}

/** Returns open vehicle envelope. */
function _getOpenVehicleEnvelope(markup: string): ClearanceBox {
  const vehicle = _attributes({
    markup,
    attribute: "data-clinic",
    value: "vehicle",
  });
  const transform = vehicle.match(/transform="translate\(([^ ]+) ([^)]+)\)"/);
  assert.ok(transform);
  const x = Number(transform[1]);
  const y = Number(transform[2]);
  assert.ok(
    _attributes({ markup, attribute: "data-awning", value: "clinic" }).includes(
      'd="M-42 -22 H20 L30 -44 H-52 Z"',
    ),
  );
  assert.ok(markup.includes('d="M-42 -21 H23 L42 -3 V18 H-42 Z"'));
  // Open awning, body and wheels plus one pixel of stroke allowance.
  return { left: x - 53, right: x + 43, top: y - 45, bottom: y + 28 };
}

/** Asserts clearance. */
function _assertClearance({
  box,
  other,
  label,
}: {
  box: ReturnType<typeof _getOpenVehicleEnvelope>;
  other: ReturnType<typeof _getOpenVehicleEnvelope>;
  label: string;
}): void {
  assert.ok(
    box.right + 6 <= other.left ||
      other.right + 6 <= box.left ||
      box.bottom + 6 <= other.top ||
      other.bottom + 6 <= box.top,
    `${label}: ${JSON.stringify(box)} intersects ${JSON.stringify(other)}`,
  );
}

/** Asserts site label clearance. */
function _assertSiteLabelClearance({
  input,
  markup,
}: {
  input: Input;
  markup: string;
}): void {
  const envelope = _getOpenVehicleEnvelope(markup);
  const neighboringCopy = [
    input.sceneLabel,
    input.copy.map,
    input.copy.clinic,
    ...input.slots.map(({ label }) => {
      return label;
    }),
    ...input.people.map(({ label }) => {
      return label;
    }),
  ];
  input.sites.forEach(({ label }) => {
    const neighbors = [
      ...neighboringCopy,
      ...input.sites
        .filter((site) => {
          return site.label !== label;
        })
        .map(prop("label")),
    ].flatMap((text) => {
      return _getLabelLineBoxes({ markup: markup, label: text });
    });
    _getLabelLineBoxes({ markup: markup, label: label }).forEach((box) => {
      neighbors.forEach((other) => {
        return _assertClearance({ box, other, label: "Neighboring text" });
      });
      _assertClearance({ box, other: envelope, label: "Open clinic vehicle" });
    });
  });
}

/** The number a tag carries and the box it is painted on. */
type NumberTag = { text: string; box: ClearanceBox };

/** Reads the tag that a slot or the person who has it carries. */
function _getNumberTag({
  markup,
  attribute,
  value,
}: Readonly<{
  markup: string;
  attribute: "data-booking" | "data-slot-tag";
  value: string;
}>): NumberTag {
  const [, content] =
    markup.match(new RegExp(`<g ${attribute}="${value}"[^>]*>(.*?)</g>`)) ?? [];
  const [box] = content?.match(/<rect [^>]*>/) ?? [];
  assert.ok(box, `${attribute}=${value}`);
  const [left, top, width, height] = ["x", "y", "width", "height"].map(
    (name) => {
      return SvgAttributes.getNumberFromMarkup({ attributes: box, name });
    },
  );
  return {
    text: content.replace(/<[^>]*>/g, ""),
    box: { left, top, right: left + width, bottom: top + height },
  };
}
export {
  _render,
  _attributes,
  _getVisibleTexts,
  ASSERTIONS,
  _getLabelLineBoxes,
  _getOpenVehicleEnvelope,
  _assertClearance,
  _assertSiteLabelClearance,
  _getNumberTag,
};
