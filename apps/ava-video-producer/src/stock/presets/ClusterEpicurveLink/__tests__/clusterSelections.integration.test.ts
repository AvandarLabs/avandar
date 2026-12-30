import assert from "node:assert/strict";
import test from "node:test";
import {
  getUnion,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  CLUSTER_INPUTS,
  clusterStage,
  getInkOf,
  getMiddle,
  getPins,
  getUnits,
  getWords,
} from "./clusterStage";

const { draw, timingThemes } = clusterStage;

/** What says which day was chosen: the rings, the outline and the key. */
const DAY_MARKS = [
  "data-focused-case",
  "data-focused-column",
  "data-focus-key",
];

test("the bracket comes in at f24 and holds the group and nobody else", () => {
  timingThemes.forEach((themeName) => {
    const getBracket = (frame: number) => {
      return getInkOf({
        markup: draw({ frame, themeName }),
        attribute: "data-investigation-bracket",
      });
    };
    assert.deepEqual(getBracket(23.75), [], themeName);
    assert.ok(getBracket(24).length > 0, themeName);
    [39, 100, 165].forEach((frame) => {
      const input = CLUSTER_INPUTS.default;
      const markup = draw({ frame, themeName });
      const bracket = getBracket(frame);
      assert.ok(
        bracket.every(({ opacity }) => {
          return opacity === 1;
        }),
        `${themeName} f${frame}`,
      );
      const box = getUnion(bracket)!;
      const held = getPins({ markup, input }).map((pin) => {
        return isInside(pin, box);
      });
      assert.deepEqual(held, [true, true, true, false, false], themeName);
    });
  });
});

test("the chosen day is marked whole at f100, and not a moment before", () => {
  timingThemes.forEach((themeName) => {
    const before = draw({ frame: 99.75, themeName });
    assert.equal(getWords({ markup: before, label: "Day 2" }).length, 1);
    DAY_MARKS.forEach((attribute) => {
      const where = `${themeName} ${attribute}`;
      assert.deepEqual(getInkOf({ markup: before, attribute }), [], where);
      [100, 120, 165].forEach((frame) => {
        const ink = getInkOf({ markup: draw({ frame, themeName }), attribute });
        assert.ok(ink.length > 0, `${where} f${frame}`);
        ink.forEach(({ opacity }) => {
          assert.ok(opacity >= 0.9, `${where} f${frame}`);
        });
      });
    });
  });
});

/** Which pins have a ring around them, in the order of the cases. */
function _getRinged(markup: string): boolean[] {
  const input = CLUSTER_INPUTS.default;
  const rings = getInkOf({ markup, attribute: "data-focused-case" });
  return getPins({ markup, input }).map((pin, index) => {
    const ring = getUnion(
      rings.filter(({ data }) => {
        return data["data-focused-case"] === input.cases[index].id;
      }),
    );
    return ring !== undefined && isInside(pin, ring);
  });
}

test("both cases of the day are ringed, and it is named as under its column", () => {
  const input = CLUSTER_INPUTS.default;
  timingThemes.forEach((themeName) => {
    [100, 165].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const markup = draw({ frame, themeName });
      const isOfDay = [false, true, false, true, false];
      assert.deepEqual(_getRinged(markup), isOfDay, where);
      const column = getUnion(
        getInkOf({ markup, attribute: "data-focused-column" }),
      )!;
      assert.deepEqual(
        getUnits({ markup, input }).map((unit) => {
          return isInside(unit, column);
        }),
        isOfDay,
        where,
      );
      const names = getWords({ markup, label: "Day 2" });
      assert.equal(names.length, 2, where);
      const [under] = names.filter(({ left }) => {
        return left > 310;
      });
      assert.ok(Math.abs(getMiddle(under).x - getMiddle(column).x) < 4, where);
    });
  });
});

test("without a chosen day there is no ring and no key", () => {
  (["changed", "denseUnknown"] as const).forEach((name) => {
    const input = CLUSTER_INPUTS[name];
    [100, 120, 165].forEach((frame) => {
      const markup = draw({ frame, input });
      DAY_MARKS.forEach((attribute) => {
        assert.deepEqual(getInkOf({ markup, attribute }), [], attribute);
      });
      input.timeBins.forEach(({ label }) => {
        assert.equal(getWords({ markup, label }).length, 1, label);
      });
    });
  });
});

test("a chosen day without cases outlines its empty column and rings no pin", () => {
  const input = CLUSTER_INPUTS.emptyDay;
  const markup = draw({ frame: 150, input });
  assert.deepEqual(getInkOf({ markup, attribute: "data-focused-case" }), []);
  const column = getUnion(
    getInkOf({ markup, attribute: "data-focused-column" }),
  )!;
  const { label } = input.timeBins[1];
  const [under] = getWords({ markup, label }).filter(({ left }) => {
    return left > 310;
  });
  assert.ok(Math.abs(getMiddle(under).x - getMiddle(column).x) < 4);
  assert.equal(getWords({ markup, label }).length, 2);
});

test("a day whose ID is empty is a real day, and only null is unknown", () => {
  const input = CLUSTER_INPUTS.minimum;
  const markup = draw({ frame: 150, input });
  const units = getUnits({ markup, input });
  const box = getUnion(getInkOf({ markup, attribute: "data-unknown-box" }))!;
  assert.deepEqual(
    units.map((unit) => {
      return isInside(unit, box);
    }),
    [false, false, true],
  );
  const column = getUnion(
    getInkOf({ markup, attribute: "data-focused-column" }),
  )!;
  assert.ok(isInside(units[0], column));
  assert.ok(units[0].right < units[1].left);
});
