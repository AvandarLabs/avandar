import assert from "node:assert/strict";

/** A point on the 960 by 600 stage. */
export type Point = { x: number; y: number };

/** One drawn good and whoever holds it. */
export type DrawnUnit = Point & { id: string; owner: string };

/** One drawn person: shoulder, feet, and the working arm and hand. */
export type DrawnPerson = {
  shoulder: Point;
  /** How tall the glyph's 48 units are drawn. */
  size: number;
  feetY: number;
  arm: Point[];
  hand: Point;
};

/** What the shelf tests compare, read back from one drawn frame. */
export type ShelfFrame = {
  units: DrawnUnit[];
  retailer: DrawnPerson;
  shopper: DrawnPerson;
  carrierX: number;
  /** The empty places of each row, by row and place. */
  slots: Array<Point & { width: number; height: number }>;
};

/** The feet of a person glyph below its shoulder, in the glyph's own units. */
const GLYPH_FEET = 25;
const GLYPH_SIZE = 48;

function _getNumbers(text: string): number[] {
  return [...text.matchAll(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)].map(Number);
}

function _getAttribute({
  tag,
  name,
}: Readonly<{ tag: string; name: string }>): number {
  const value = tag.match(new RegExp(`\\s${name}="([^"]+)"`))?.[1];
  assert.ok(value !== undefined, `${name} is missing in ${tag}`);
  return Number(value);
}

function _readPerson({
  markup,
  role,
  glyph,
}: Readonly<{
  markup: string;
  role: "retailer" | "shopper";
  glyph: string;
}>): DrawnPerson {
  const [x, y, scale] = _getNumbers(glyph);
  const arm = markup.match(new RegExp(`data-${role}-arm="".*?\\sd="([^"]+)"`));
  const hand = markup.match(new RegExp(`<circle data-${role}-hand[^>]*>`));
  assert.ok(arm && hand, `the ${role} has no arm or hand`);
  const joints = _getNumbers(arm[1]);
  return {
    shoulder: { x, y },
    size: scale * GLYPH_SIZE,
    feetY: y + GLYPH_FEET * scale,
    arm: Array.from({ length: joints.length / 2 }, (_, index) => {
      return { x: joints[index * 2], y: joints[index * 2 + 1] };
    }),
    hand: {
      x: _getAttribute({ tag: hand[0], name: "cx" }),
      y: _getAttribute({ tag: hand[0], name: "cy" }),
    },
  };
}

/** Reads the goods, people, carrier and shelf places out of a drawn frame. */
export function readShelfFrame(markup: string): ShelfFrame {
  const glyphs = [
    ...markup.matchAll(/<g transform="(translate\([^)]+\) scale\([^)]+\))"/g),
  ].map((match) => {
    return match[1];
  });
  assert.equal(glyphs.length, 2, "one retailer and one shopper are drawn");
  const carrier = markup.match(/<g data-carrier="[^"]*" transform="([^"]+)"/);
  assert.ok(carrier, "the carrier is drawn");
  return {
    units: [
      ...markup.matchAll(
        /<g data-good="([^"]*)" data-unit="([^"]*)" data-owner="([^"]*)" transform="translate\(([^ ]+) ([^)]+)\)"/g,
      ),
    ].map(([, good, unit, owner, x, y]) => {
      return { id: `${good}:${unit}`, owner, x: Number(x), y: Number(y) };
    }),
    retailer: _readPerson({ markup, role: "retailer", glyph: glyphs[0] }),
    shopper: _readPerson({ markup, role: "shopper", glyph: glyphs[1] }),
    carrierX: _getNumbers(carrier[1])[0],
    slots: [...markup.matchAll(/<rect [^>]*stroke-dasharray[^>]*>/g)].map(
      ([rect]) => {
        return {
          x: _getAttribute({ tag: rect, name: "x" }),
          y: _getAttribute({ tag: rect, name: "y" }),
          width: _getAttribute({ tag: rect, name: "width" }),
          height: _getAttribute({ tag: rect, name: "height" }),
        };
      },
    ),
  };
}
