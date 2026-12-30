import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getExpectedOutcome,
  getKeys,
  getLanding,
  getMarked,
  getTallies,
  getTrays,
  TRIAGE_INPUTS,
  TRIAGE_NAMES,
  triageStage,
  type Outcome,
} from "./triageStage";

const { draw } = triageStage;

test("the trays stand in the order in which rows need them, empty ones last", () => {
  const orders = TRIAGE_NAMES.map((name) => {
    const input = TRIAGE_INPUTS[name];
    const markup = draw({ input, frame: 45 });
    const settled = draw({ input, frame: 150 });
    assert.deepEqual(getTrays(settled), getTrays(markup), `${name} moves`);
    return [
      name,
      getTrays(markup).map(({ outcome }) => {
        return outcome;
      }),
    ];
  });
  assert.deepEqual(Object.fromEntries(orders), {
    default: ["missing", "range", "nonNumeric"],
    minimum: ["missing", "nonNumeric", "range"],
    dense: ["missing", "nonNumeric", "range"],
    changed: ["missing", "nonNumeric", "range"],
    samePlace: ["range", "missing", "nonNumeric"],
    samePlaceHidden: ["range", "missing", "nonNumeric"],
    sixInOneTray: ["missing", "nonNumeric", "range"],
    allValid: ["missing", "nonNumeric", "range"],
    cluster: ["missing", "nonNumeric", "range"],
    corners: ["missing", "nonNumeric", "range"],
    mixed: ["nonNumeric", "range", "missing"],
  });
});

test("the default trays read 2, 3, 4 from left to right", () => {
  [102, 120, 165].forEach((frame) => {
    const markup = draw({ input: TRIAGE_INPUTS.default, frame });
    const keys = Object.values(getKeys(markup));
    const read = getTrays(markup).map(({ left, right, top, bottom }) => {
      return keys.flatMap(({ x, y }, index) => {
        const isIn = x > left && x < right && y > top && y < bottom;
        return isIn ? [index + 1] : [];
      });
    });
    assert.deepEqual(read, [[2], [3], [4]], `f${frame}`);
  });
});

test("every row ends in one place, and the tallies add up to all of them", () => {
  TRIAGE_NAMES.forEach((name) => {
    const input = TRIAGE_INPUTS[name];
    const last = getLanding(input.rows.length - 1);
    [last, 135, 165].forEach((frame) => {
      const markup = draw({ input, frame });
      const counts = Object.values(getTallies(markup));
      assert.equal(
        counts.reduce((sum, count) => {
          return sum + count;
        }, 0),
        input.rows.length,
        `${name} f${frame}`,
      );
      const trays = getTrays(markup);
      input.rows.forEach((row) => {
        const { x, y } = getKeys(markup)[row.id];
        const place =
          trays.find(({ left, right, top, bottom }) => {
            return x > left && x < right && y > top && y < bottom;
          })?.outcome ?? "plotted";
        assert.equal(place, getExpectedOutcome(row), `${name} ${row.id}`);
      });
    });
  });
});

test("two rows at one place share one point, with both keys beside it", () => {
  [TRIAGE_INPUTS.samePlace, TRIAGE_INPUTS.samePlaceHidden].forEach((input) => {
    const markup = draw({ input, frame: 120 });
    const points = getMarked({ markup, name: "data-plotted-point" }).map(
      ({ cx, cy }) => {
        return `${cx} ${cy}`;
      },
    );
    assert.deepEqual([...new Set(points)], ["50 390"]);
    assert.equal(getTallies(markup).plotted, 2);
    const digits = getWordsFromMarkup(markup).filter(
      ({ left, right, top, bottom, label }) => {
        const isNear = left > 40 && right < 110 && top > 340 && bottom < 392;
        return isNear && /^\d$/.test(label);
      },
    );
    assert.deepEqual(
      digits
        .map(({ label }) => {
          return label;
        })
        .sort(),
      ["1", "2"],
    );
  });
});

test("hidden values are not in the markup on any frame", () => {
  [0, 45, 50, 78, 120, 165].forEach((frame) => {
    const markup = draw({
      input: {
        ...TRIAGE_INPUTS.changed,
        rows: [
          { id: "a", latitude: "hidden-one", longitude: -123.4321 },
          { id: "b", latitude: 87.6543, longitude: 12.3456 },
          { id: "c", latitude: 87.6543, longitude: 12.3456 },
        ],
      },
      frame,
    });
    ["hidden-one", "123.4321", "87.6543", "12.3456"].forEach((value) => {
      assert.ok(!markup.includes(value), `f${frame} ${value}`);
    });
    assert.doesNotMatch(markup, /data-lit-value|±/);
  });
});

test("the limits themselves are plotted and the next number is not", () => {
  const rows = [
    { id: "a", latitude: 90, longitude: 180 },
    { id: "b", latitude: -90, longitude: -180 },
    { id: "c", latitude: 90.0001, longitude: 0 },
    { id: "d", latitude: 0, longitude: -180.0001 },
  ];
  const input = { ...TRIAGE_INPUTS.default, rows };
  assert.deepEqual(getTallies(draw({ input, frame: 150 })), {
    plotted: 2,
    range: 2,
    missing: 0,
    nonNumeric: 0,
  });
});
