import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  CLUSTER_INPUT_NAMES,
  CLUSTER_INPUTS,
  clusterStage,
  getGuides,
  getInkOf,
  getMiddle,
  getPins,
  getPointsAlong,
  getWords,
} from "./clusterStage";
import type { Input } from "../ClusterEpicurveLink.schema";

const { draw, getTheme } = clusterStage;

/** Where a case was recorded, in canvas units. */
function _getPlace({ x, y }: Readonly<{ x: number; y: number }>): {
  x: number;
  y: number;
} {
  return { x: 56 + x * 2.08, y: 140 + y * 2.38 };
}

test("pins stand apart on the map, each on its place or tied to it", () => {
  CLUSTER_INPUT_NAMES.forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    const markup = draw({ frame: 150, input });
    const pins = getPins({ markup, input });
    const map = getUnion(getInkOf({ markup, attribute: "data-case-map" }))!;
    const ties = getInkOf({ markup, attribute: "data-pin-tie" });
    pins.forEach((pin, index) => {
      const where = `${name} ${index}`;
      const middle = getMiddle(pin);
      assert.ok(isInside(pin, map), where);
      const [own] = getWords({ markup, label: String(index + 1) }).filter(
        (word) => {
          return isInside(word, pin);
        },
      );
      assert.ok(own, `${where} has its number`);
      pins.slice(index + 1).forEach((other) => {
        const { x, y } = getMiddle(other);
        const apart = Math.hypot(x - middle.x, y - middle.y);
        assert.ok(apart > 24, `${where} ${apart}`);
      });
      const { id, x, y } = input.cases[index];
      const place = _getPlace({ x, y });
      const away = Math.hypot(place.x - middle.x, place.y - middle.y);
      const isTied = ties.some(({ data }) => {
        return data["data-pin-tie"] === id;
      });
      assert.equal(isTied, away > 0.01, where);
      const longest = name === "dense" || name === "onePlace" ? 110 : 80;
      assert.ok(away <= longest, `${where} is ${away} off its place`);
      const tie = getPointsAlong({ points: [place, middle] });
      pins.forEach((other, otherIndex) => {
        const { x: otherX, y: otherY } = getMiddle(other);
        const isClear = tie.every((point) => {
          return Math.hypot(point.x - otherX, point.y - otherY) > 11;
        });
        assert.ok(otherIndex === index || isClear, `${where} ${otherIndex}`);
      });
    });
  });
});

/** Three investigated cases far apart, and two others close to each other. */
const DEEP_PLACES = [
  [10, 10],
  [90, 60],
  [20, 60],
  [50, 20],
  [52, 22],
];

test("cases deep inside the bracket stay near their places", () => {
  const input: Input = {
    ...CLUSTER_INPUTS.default,
    cases: CLUSTER_INPUTS.default.cases.map((record, index) => {
      const [x, y] = DEEP_PLACES[index];
      return { ...record, x, y };
    }),
  };
  const pins = getPins({ markup: draw({ frame: 150, input }), input });
  pins.slice(3).forEach((pin, index) => {
    const { x, y } = getMiddle(pin);
    const place = _getPlace(input.cases[index + 3]);
    const away = Math.hypot(x - place.x, y - place.y);
    assert.ok(away > 25 && away < 60, `${index} ${away}`);
  });
});

/** Inputs with so many cases that others stand among the investigated. */
const MIXED_INPUTS: readonly string[] = [
  "denseUnknown",
  "spread",
  "emptyDay",
  "widest",
  "weekdays",
  "isoDates",
  "tight",
];

/** Four places, and the last one of a case that is not investigated. */
const TIGHT_PLACES = [
  [34, 96],
  [81, 39],
  [52, 81],
  [89, 59],
];
/** The last pin has no free place near, and would stand on the bracket. */
const TIGHT: Input = {
  ...CLUSTER_INPUTS.spread,
  cases: TIGHT_PLACES.map(([x, y], index) => {
    return { ...CLUSTER_INPUTS.spread.cases[index], x, y };
  }),
  investigationCaseIds: ["case-0", "case-1", "case-2"],
};

test("the bracket runs through no pin, and keeps others out where it can", () => {
  [...CLUSTER_INPUT_NAMES, "tight" as const].forEach((name) => {
    const input = name === "tight" ? TIGHT : CLUSTER_INPUTS[name];
    const markup = draw({ frame: 150, input });
    const bracket = getInkOf({
      markup,
      attribute: "data-investigation-bracket",
    });
    const box = getUnion(bracket)!;
    getPins({ markup, input }).forEach((pin, index) => {
      const { id } = input.cases[index];
      const isIn = input.investigationCaseIds.includes(id);
      const isWhole = isInside(pin, box) || !isOverlapping(pin, box);
      assert.ok(isWhole, `${name} ${index} is struck`);
      assert.ok(!isIn || isInside(pin, box), `${name} ${index}`);
      if (!MIXED_INPUTS.includes(name)) {
        assert.equal(isOverlapping(pin, box), isIn, `${name} ${index}`);
      }
    });
    getInkOf({ markup, attribute: "data-pin-tie" }).forEach((dot) => {
      // The tie itself may cross the bracket. The dot on the place may not.
      const isDot = Math.abs(dot.right - dot.left - 6) < 0.01;
      const isWhole = isInside(dot, box) || !isOverlapping(dot, box);
      assert.ok(!isDot || isWhole, `${name} ${JSON.stringify(dot)}`);
    });
  });
});

/** The straight line of the first case would pass over the second place. */
const IN_THE_WAY: Input = {
  ...CLUSTER_INPUTS.minimum,
  cases: CLUSTER_INPUTS.minimum.cases.map((record, index) => {
    return index === 1 ? { ...record, x: 37, y: 39.5 } : record;
  }),
};

test("no line passes over the dot of another case", () => {
  (["minimum", "nearEdge", "inTheWay"] as const).forEach((name) => {
    const input = name === "inTheWay" ? IN_THE_WAY : CLUSTER_INPUTS[name];
    [48, 68, 88].forEach((frame) => {
      const markup = draw({ frame, input });
      getGuides(markup).forEach((guide) => {
        const line = getPointsAlong(guide);
        input.cases.forEach((record) => {
          const { x, y } = _getPlace(record);
          const away = Math.min(
            ...line.map((point) => {
              return Math.hypot(point.x - x, point.y - y);
            }),
          );
          const where = `${name} f${frame} ${guide.id} ${record.id} ${away}`;
          assert.ok(record.id === guide.id || away > 4, where);
        });
      });
    });
  });
});

test("rings leave the numbers of all cases free", () => {
  ["classic", "heavy-lines", "thickest-lines"].forEach((themeName) => {
    CLUSTER_INPUT_NAMES.forEach((name) => {
      const input = CLUSTER_INPUTS[name];
      const markup = draw({ frame: 100, input, themeName });
      const words = getWordsFromMarkup(markup);
      const { stroke } = getTheme(themeName).semantic;
      const reach = Math.min(stroke.default * stroke.scale, 5) / 2;
      [
        ...markup.matchAll(
          /data-focused-case="[^"]*"[^]*?<circle cx="([^"]*)" cy="([^"]*)" r="([^"]*)"/g,
        ),
      ].forEach(([, cx, cy, r]) => {
        const [x, y, radius] = [cx, cy, r].map(Number);
        words.forEach(({ left, top, right, bottom, label }) => {
          const [nearX, nearY] = [
            Math.max(left, Math.min(x, right)),
            Math.max(top, Math.min(y, bottom)),
          ];
          const farX = Math.max(Math.abs(left - x), Math.abs(right - x));
          const farY = Math.max(Math.abs(top - y), Math.abs(bottom - y));
          const isOutside =
            Math.hypot(nearX - x, nearY - y) >= radius + reach - 0.01;
          const isWithin = Math.hypot(farX, farY) <= radius - reach + 0.6;
          assert.ok(
            isOutside || isWithin,
            `${themeName} ${name} ${label} ${x} ${y}`,
          );
        });
      });
    });
  });
});
