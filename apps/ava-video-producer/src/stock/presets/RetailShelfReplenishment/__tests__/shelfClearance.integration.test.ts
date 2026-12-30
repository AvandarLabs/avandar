import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  readShelfFrame,
  type DrawnUnit,
  type ShelfFrame,
} from "./readShelfFrame";
import { getCarrierBox } from "./shelfFigures";
import {
  getBoxAround,
  getGap,
  getLinesFromMarkup,
  getPersonBoxes,
  getPointsAlong,
  getUnitBox,
  type Box,
} from "./shelfInk";
import {
  getShelfInput,
  getSmoothThemeName,
  SHELF_INPUTS,
  SHELF_STAGE,
} from "./shelfStage";
import type { Input } from "../RetailShelfReplenishment.schema";

/** The themes whose curves bend a path in time the most. */
const MOVING_THEMES = [
  "classic",
  "overshooting-travel",
  "reversing-travel",
  "anticipating-travel",
];

/** Something a carried good may come near, and how near at least. */
type Obstacle = { name: string; box: Box; least: number };

/**
 * Half of the widest line and of the widest outline of a good, and what both
 * may stray when they are drawn by hand.
 */
const LINE_GAP = 6.5;

function _getLineObstacles(markup: string): Obstacle[] {
  return ["data-shelf-boards", "data-counter", "data-basket"].flatMap(
    (marker) => {
      const lines = getLinesFromMarkup({ markup, marker });
      // The last piece of the basket is the handle in the shopper's own hand.
      const own = marker === "data-basket" ? lines.slice(0, -1) : lines;
      return own.map((line) => {
        // A good stands on the bottom of the basket and between its walls,
        // which lean, so their boxes are wider than they are.
        const least = marker === "data-basket" ? 1 : LINE_GAP;
        return { name: marker, box: getBoxAround(line), least };
      });
    },
  );
}

/** Everything a carried good may come near but never strike. */
function _getObstacles({
  markup,
  drawn,
  carried,
}: Readonly<{
  markup: string;
  drawn: ShelfFrame;
  carried: DrawnUnit;
}>): Obstacle[] {
  const other = carried.owner === "retailer-hand" ? "shopper" : "retailer";
  const person = getPersonBoxes({
    person: drawn[other],
    hasBadge: other === "retailer",
    stroke: 2.5,
  }).map((box) => {
    return { name: other, box, least: 0 };
  });
  const goods = drawn.units
    .filter(({ id }) => {
      return id !== carried.id;
    })
    .map((unit) => {
      return { name: unit.id, box: getUnitBox(unit), least: 4 };
    });
  return [..._getLineObstacles(markup), ...person, ...goods];
}

/** Checks every good that is in a hand at a frame, and counts them. */
function _assertCarriedClear({
  input,
  frame,
  themeName,
}: Readonly<{ input: Input; frame: number; themeName: string }>): number {
  const markup = SHELF_STAGE.draw({ input, frame, themeName });
  const drawn = readShelfFrame(markup);
  const inHand = drawn.units.filter(({ owner }) => {
    return owner.endsWith("-hand");
  });
  inHand.forEach((carried) => {
    _getObstacles({ markup, drawn, carried }).forEach(
      ({ name, box, least }) => {
        const gap = getGap(getUnitBox(carried), box);
        const at = `f${frame}: ${carried.id} is ${gap} from ${name}`;
        assert.ok(gap >= least, at);
      },
    );
  });
  return inHand.length;
}

MOVING_THEMES.forEach((themeName) => {
  test(`a carried good strikes no board, leg, rim, good or other person under ${themeName}`, () => {
    SHELF_INPUTS.forEach(({ id, input }) => {
      const numCarried = getQuarterFrames({ from: 53, to: 116 }).reduce(
        (sum, frame) => {
          return sum + _assertCarriedClear({ input, frame, themeName });
        },
        0,
      );
      assert.ok(numCarried > 0, id);
    });
  });
});

/** Checks both working arms of a frame against words, boards and faces. */
function _assertArmsClear({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): void {
  const markup = SHELF_STAGE.draw({ input, frame });
  const drawn = readShelfFrame(markup);
  assert.ok(
    markup.lastIndexOf('-arm=""') < markup.indexOf("<g data-good="),
    "arms are painted before goods",
  );
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  const boards = getLinesFromMarkup({
    markup,
    marker: "data-shelf-boards",
  }).map(getBoxAround);
  (["retailer", "shopper"] as const).forEach((role) => {
    const { arm, shoulder, size } = drawn[role];
    const face = { x: shoulder.x, y: shoulder.y - (14 * size) / 48 };
    getPointsAlong(arm).forEach(({ x, y }) => {
      const at = `f${frame}: ${role}'s arm at ${x},${y}`;
      const ink = { left: x - 2, right: x + 2, top: y - 2, bottom: y + 2 };
      [...texts, ...boards].forEach((box) => {
        if (!(getGap(ink, box) >= 0)) {
          assert.fail(`${at} on ${JSON.stringify(box)}`);
        }
      });
      const distance = Math.hypot(x - face.x, y - face.y);
      assert.ok(distance >= (7 * size) / 48, `${at} on their face`);
    });
  });
}

test("no arm crosses a word, a board or its person's face, and goods hide the arms", () => {
  SHELF_INPUTS.forEach(({ input }) => {
    getQuarterFrames({ from: 14, to: 118 }).forEach((frame) => {
      _assertArmsClear({ input, frame });
    });
  });
});

/** The rows that change how the carrier travels, or how wide people are. */
const CARRIER_THEMES = [
  ...MOVING_THEMES,
  "heavy-lines",
  "wildest-lines",
  "thickest-lines",
  "slowest-everything",
  "zero-tempo",
];

test("the carrier with its load passes under the counter and stops short of the retailer", () => {
  CARRIER_THEMES.forEach((themeName) => {
    const smooth = getSmoothThemeName(themeName);
    const stroke = 2.5 * SHELF_STAGE.getTheme(smooth).semantic.stroke.scale;
    ["concentrated", "changed"].forEach((id) => {
      const input = getShelfInput(id);
      getQuarterFrames({ from: 32, to: 58 }).forEach((frame) => {
        const markup = SHELF_STAGE.draw({ input, frame, themeName: smooth });
        const drawn = readShelfFrame(markup);
        const carrier = getCarrierBox({ ...drawn, markup });
        const at = `${themeName}: ${id} f${frame}`;
        getLinesFromMarkup({ markup, marker: "data-counter" }).forEach(
          (line) => {
            assert.ok(getGap(carrier, getBoxAround(line)) >= 4, at);
          },
        );
        getPersonBoxes({
          person: drawn.retailer,
          hasBadge: true,
          stroke,
        }).forEach((box) => {
          const gap = getGap(carrier, box);
          assert.ok(gap >= 0, `${at}: ${gap}`);
        });
      });
    });
  });
});

test("the thickest lines stay as wide as the room between goods and boards allows", () => {
  const markup = SHELF_STAGE.draw({
    input: getShelfInput("concentrated"),
    frame: 61,
    themeName: "thickest-lines",
  });
  const getWidths = (pattern: RegExp): number[] => {
    const tags = markup.match(pattern) ?? [];
    assert.ok(tags.length > 0, String(pattern));
    return tags.map((tag) => {
      return Number(tag.match(/stroke-width="([^"]+)"/)?.[1]);
    });
  };
  getWidths(/<g data-good=[^>]*><rect[^>]*>/g).forEach((width) => {
    assert.ok(width <= 3, `a good's outline is ${width} wide`);
  });
  getWidths(
    /<path [^>]*data-(?:shelf-boards|basket|counter|deck)[^>]*>/g,
  ).forEach((width) => {
    assert.ok(width <= 4, `a line is ${width} wide`);
  });
});

test("hand-drawn lines leave every good, person and place where it is", () => {
  const input = getShelfInput("concentrated");
  getQuarterFrames({ from: 52, to: 116 }).forEach((frame) => {
    const [smooth, wild] = ["classic", "wildest-lines"].map((themeName) => {
      const markup = SHELF_STAGE.draw({ input, frame, themeName });
      return [
        ...markup.matchAll(
          /<g data-good="[^"]*"[^>]*>|<circle data-(?:retailer|shopper)-hand[^>]*c[xy]="[^"]*"/g,
        ),
      ].join("\n");
    });
    assert.equal(wild, smooth, `f${frame}`);
  });
});
