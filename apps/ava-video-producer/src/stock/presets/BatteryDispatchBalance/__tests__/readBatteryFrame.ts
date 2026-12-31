import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { getBallotPaintFromMarkup } from "../../ResidentBudgetBallots/__tests__/ballotPaint";
import type {
  BallotPaint,
  PaintedShape,
  PaintedText,
} from "../../ResidentBudgetBallots/__tests__/ballotPaint";

/** One of the four ways energy moves in a cycle. */
export type LegName = "charge" | "chargeLoss" | "delivery" | "dischargeLoss";

/** The window a label tab stands for, and how it is drawn. */
export type DrawnWindow = { name: string; state: string };

/** The parts of one drawn frame the energy rules are about. */
export type BatteryFrame = {
  paint: BallotPaint;
  /** Height of the stored energy inside the vessel. */
  fillHeight: number;
  /** Where the fill rests. */
  fillBottom: number;
  hand: { x: number; y: number };
  button: { x: number; y: number };
  /** Bright strokes with paint on them. */
  activeLegs: LegName[];
  /** Everything a leg paints, bright or quiet, arrowheads included. */
  legInk: Record<LegName, PaintedShape[]>;
  windows: DrawnWindow[];
  /** Amounts and operators of the equation, read from left to right. */
  equation: string;
  texts: PaintedText[];
};

const LEG_MARKERS: Record<LegName, { name: string; value: string }> = {
  charge: { name: "data-charge-path", value: "true" },
  chargeLoss: { name: "data-loss-channel", value: "charge" },
  delivery: { name: "data-delivery-path", value: "true" },
  dischargeLoss: { name: "data-loss-channel", value: "discharge" },
};
const LEG_NAMES = Object.keys(LEG_MARKERS) as LegName[];

function _getNumber(attributes: Readonly<Record<string, string>>) {
  return (name: string): number => {
    assert.ok(attributes[name] !== undefined, `${name} is not drawn`);
    return Number(attributes[name]);
  };
}

/** Share of a stroke its dash paints. A stroke without a dash is whole. */
export function getPaintedShare({
  attributes,
}: Pick<PaintedShape, "attributes">): number {
  const { "stroke-dasharray": dash, "stroke-dashoffset": offset } = attributes;
  return dash === undefined ? 1 : 1 - Number(offset ?? 0) / Number(dash);
}

/** Whether a shape leaves any paint on the canvas. */
export function isPainted(shape: Readonly<PaintedShape>): boolean {
  return shape.ink !== undefined && getPaintedShare(shape) > 1e-9;
}

function _getShapesFromLeg({
  paint,
  leg,
}: Readonly<{ paint: BallotPaint; leg: LegName }>): {
  active: PaintedShape[];
  quiet: PaintedShape[];
} {
  const { name, value } = LEG_MARKERS[leg];
  return {
    active: paint.shapes.filter(({ markers }) => {
      return markers[name] === value || markers["data-active-route"] === leg;
    }),
    quiet: paint.shapes.filter(({ markers }) => {
      return markers["data-route-track"] === leg;
    }),
  };
}

function _getCenter({
  markup,
  marker,
}: Readonly<{ markup: string; marker: string }>): { x: number; y: number } {
  const [tag] =
    markup.match(new RegExp(`<circle[^>]*data-${marker}="[^>]*>`)) ?? [];
  assert.ok(tag, `${marker} is not drawn`);
  const [, x] = tag.match(/ cx="([^"]*)"/)!;
  const [, y] = tag.match(/ cy="([^"]*)"/)!;
  return { x: Number(x), y: Number(y) };
}

/** Amounts and operators stand on one row, without labels or qualifiers. */
function _getEquation(texts: readonly PaintedText[]): string {
  return texts
    .filter(({ markers, label }) => {
      return (
        "data-energy-equation" in markers && /^(?:[+=]|-?\d.*)$/.test(label)
      );
    })
    .sort((first, second) => {
      return first.left - second.left;
    })
    .map(prop("label"))
    .join(" ");
}

/** Reads the energy story one drawn frame tells. */
export function readBatteryFrame(markup: string): BatteryFrame {
  const paint = getBallotPaintFromMarkup(markup);
  const fill = paint.shapes.find(({ markers }) => {
    return "data-battery-fill" in markers;
  });
  assert.ok(fill, "the stored energy is not drawn");
  const get = _getNumber(fill.attributes);
  const legs = LEG_NAMES.map((leg) => {
    return { leg, ..._getShapesFromLeg({ paint, leg }) };
  });
  return {
    paint,
    fillHeight: get("height"),
    fillBottom: get("y") + get("height"),
    hand: _getCenter({ markup, marker: "dispatch-hand" }),
    button: _getCenter({ markup, marker: "dispatch-button" }),
    activeLegs: legs.flatMap(({ leg, active }) => {
      return active.some(isPainted) ? [leg] : [];
    }),
    legInk: Object.fromEntries(
      legs.map(({ leg, active, quiet }) => {
        return [leg, [...active, ...quiet].filter(isPainted)];
      }),
    ) as BatteryFrame["legInk"],
    windows: [
      ...markup.matchAll(/data-window="([^"]*)" data-window-state="([^"]*)"/g),
    ].map(([, name, state]) => {
      return { name, state };
    }),
    equation: _getEquation(paint.texts),
    texts: paint.texts,
  };
}
