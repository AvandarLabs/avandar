import assert from "node:assert/strict";
import { isDefined } from "@avandar/utils";
import {
  getInkFromShapes,
  getSharedBox,
  type Box,
  type PaintedShape,
} from "../../ResidentBudgetBallots/__tests__/ballotPaint";
import { isPainted, type BatteryFrame } from "./readBatteryFrame";

const CANVAS: Box = { left: 0, top: 0, right: 960, bottom: 600 };
/** How far a steady hand-drawn outline may stray from its edge. */
const STRAY = 1.5;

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

/** The room the casing covers with its outline. */
function _getWall(drawn: BatteryFrame): Box {
  const [casing, outline = casing] = drawn.paint.shapes.filter(
    ({ markers }) => {
      return "data-battery-casing" in markers;
    },
  );
  // A hand-drawn outline has its exact edge from the fill drawn before it.
  const isHandDrawn = outline !== casing;
  const reach =
    Number(outline.attributes["stroke-width"]) / 2 + (isHandDrawn ? STRAY : 0);
  const { left, top, right, bottom } = casing.shape;
  return {
    left: left - reach,
    top: top - reach,
    right: right + reach,
    bottom: bottom + reach,
  };
}

/** A shape without its outline. A straight line gets a sliver of room. */
function _getCore({ shape: { left, top, right, bottom } }: PaintedShape): Box {
  return {
    left,
    top,
    right: right === left ? right + 0.01 : right,
    bottom: bottom === top ? bottom + 0.01 : bottom,
  };
}

/** What is painted later must leave every route and arrowhead in sight. */
function _assertRoutesInSight({
  drawn,
  label,
}: Readonly<{ drawn: BatteryFrame; label: string }>): void {
  const wall = _getWall(drawn);
  const isHandDrawn = drawn.paint.shapes.some(({ markers }) => {
    return "data-rough-box" in markers;
  });
  Object.entries(drawn.legInk).forEach(([leg, shapes]) => {
    const isCover = (shape: PaintedShape): boolean => {
      return isPainted(shape) && !shapes.includes(shape);
    };
    shapes.forEach((route) => {
      const core = _getCore(route);
      const isHead = route.attributes["stroke-width"] === undefined;
      drawn.paint.shapes.forEach((later) => {
        const isCasing = "data-battery-casing" in later.markers;
        const cover = isCasing ? wall : later.ink;
        // A hand-drawn line has no exact ends to compare. Its head has.
        const isComparable = isHead || !isHandDrawn;
        if (later.order > route.order && isComparable && isCover(later)) {
          const hidden = cover && getSharedBox(core, cover);
          assert.ok(
            !hidden,
            `${label}: ${leg} is covered at ${JSON.stringify(hidden)}`,
          );
        }
      });
    });
  });
}

/** Asserts that every text, route and mark of a frame has its place alone. */
export function assertEverythingApart(
  options: Readonly<{ drawn: BatteryFrame; label: string }>,
): void {
  _assertTextsApart(options);
  _assertPartsApart(options);
  _assertOnOwnTab(options);
  _assertRoutesInSight(options);
}
