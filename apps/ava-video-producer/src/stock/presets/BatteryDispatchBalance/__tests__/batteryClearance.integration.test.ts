/** Every text and every route has its place alone, in every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { isDefined } from "@avandar/utils";
import {
  getInkFromShapes,
  getSharedBox,
  type Box,
  type PaintedShape,
} from "../../ResidentBudgetBallots/__tests__/ballotPaint";
import { drawBattery, THEME_NAMES, type InputName } from "./batteryStage";
import { readBatteryFrame, type BatteryFrame } from "./readBatteryFrame";

const CANVAS: Box = { left: 0, top: 0, right: 960, bottom: 600 };
/** Rest, both moves, the press and the written account. */
const FRAMES = [20, 64, 82, 100, 150];
const LONGEST_INPUTS: InputName[] = [
  "changed",
  "changed-vertical",
  "wide-letters",
  "wide-letters-vertical",
  "wide-signs",
  "wide-signs-vertical",
  "long-amounts",
];

/**
 * Four lines a caption, in letters the studio fonts do not hold. A studio
 * theme refuses these inputs before it draws them.
 */
const TALLEST_INPUTS: InputName[] = ["dense", "vertical-dense"];
const STUDIO_THEMES = ["figtree-studio", "inter-studio"];

type NamedInk = { name: string; ink: Box };

function _getInkOf({
  drawn,
  name,
  isPart,
}: Readonly<{
  drawn: BatteryFrame;
  name: string;
  isPart: (shape: PaintedShape) => boolean;
}>): NamedInk[] {
  const ink = getInkFromShapes(drawn.paint.shapes.filter(isPart));
  return ink ? [{ name, ink }] : [];
}

/** The operator with their hand and button, the only marks at that height. */
function _isOperator({ markers, tag, shape }: PaintedShape): boolean {
  const isWindow = "data-window" in markers;
  const isRoute =
    "data-route-track" in markers || "data-active-route" in markers;
  return !isWindow && !isRoute && tag !== "rect" && shape.bottom < 140;
}

function _getRoutes(drawn: BatteryFrame): NamedInk[] {
  return Object.entries(drawn.legInk).flatMap(([name, shapes]) => {
    const ink = getInkFromShapes(shapes);
    return ink ? [{ name, ink }] : [];
  });
}

/** The big parts of the drawing, whose places no text may reach into. */
function _getParts(drawn: BatteryFrame): NamedInk[] {
  return [
    ..._getInkOf({
      drawn,
      name: "casing",
      isPart: ({ markers }) => {
        return "data-battery-casing" in markers;
      },
    }),
    ..._getInkOf({ drawn, name: "operator", isPart: _isOperator }),
    ..._getRoutes(drawn),
  ];
}

function _assertInside({
  inner,
  outer,
  label,
}: Readonly<{ inner: Box; outer: Box; label: string }>): void {
  assert.ok(
    inner.left >= outer.left &&
      inner.top >= outer.top &&
      inner.right <= outer.right &&
      inner.bottom <= outer.bottom,
    `${label}: ${JSON.stringify([inner, outer])}`,
  );
}

/** A window's name stands on its tab and inside the tab's outline. */
function _assertOnOwnTab({
  drawn,
  label,
}: Readonly<{ drawn: BatteryFrame; label: string }>): void {
  ["charge", "dispatch"].forEach((name) => {
    const isOwn = ({ markers }: { markers: Record<string, string> }) => {
      return markers["data-window"] === name;
    };
    const [text] = drawn.texts.filter(isOwn);
    const reach = drawn.paint.shapes
      .filter(isOwn)
      .map(({ shape, ink }) => {
        return ink ? { shape, stroke: ink.right - shape.right } : undefined;
      })
      .filter(isDefined);
    reach.slice(0, 1).forEach(({ shape, stroke }) => {
      const outer = {
        left: shape.left + stroke,
        top: shape.top + stroke,
        right: shape.right - stroke,
        bottom: shape.bottom - stroke,
      };
      _assertInside({ inner: text, outer, label: `${label} ${name} tab` });
    });
  });
}

function _assertTextsApart({
  drawn,
  label,
}: Readonly<{ drawn: BatteryFrame; label: string }>): void {
  const parts = _getParts(drawn);
  drawn.texts.forEach((text, index) => {
    const name = `${label} "${text.label}"`;
    _assertInside({ inner: text, outer: CANVAS, label: name });
    drawn.texts.slice(index + 1).forEach((other) => {
      assert.ok(!getSharedBox(text, other), `${name} is on "${other.label}"`);
    });
    parts.forEach((part) => {
      assert.ok(!getSharedBox(text, part.ink), `${name} is on ${part.name}`);
    });
  });
}

/** Losses leave from the pipe or the battery and touch nothing after that. */
function _assertPartsApart({
  drawn,
  label,
}: Readonly<{ drawn: BatteryFrame; label: string }>): void {
  const parts = Object.fromEntries(
    _getParts(drawn).map(({ name, ink }) => {
      return [name, ink];
    }),
  );
  const pairs = [
    ["operator", "charge"],
    ["operator", "chargeLoss"],
    ["operator", "casing"],
    ["chargeLoss", "casing"],
    ["delivery", "dischargeLoss"],
  ];
  pairs.forEach(([first, second]) => {
    assert.ok(
      !parts[first] ||
        !parts[second] ||
        !getSharedBox(parts[first], parts[second]),
      `${label}: ${first} is on ${second}`,
    );
  });
  Object.entries(parts).forEach(([name, inner]) => {
    _assertInside({ inner, outer: CANVAS, label: `${label} ${name}` });
  });
}

THEME_NAMES.forEach((themeName) => {
  test(`${themeName}: no text or route runs into another`, () => {
    const inputNames = STUDIO_THEMES.includes(themeName)
      ? LONGEST_INPUTS
      : [...LONGEST_INPUTS, ...TALLEST_INPUTS];
    inputNames.forEach((inputName) => {
      FRAMES.forEach((frame) => {
        const drawn = readBatteryFrame(
          drawBattery({ frame, inputName, themeName }),
        );
        const label = `${inputName} f${frame}`;
        _assertTextsApart({ drawn, label });
        _assertPartsApart({ drawn, label });
        _assertOnOwnTab({ drawn, label });
      });
    });
  });
});
