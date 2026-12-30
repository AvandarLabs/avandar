import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getViewSides,
  getViewWords,
  SUBSCRIPTION_INPUTS,
  subscriptionStage,
} from "./subscriptionStage";
import type { Input } from "../FilterSubscriptionScope.schema";

const { draw, makeElement, timingThemes } = subscriptionStage;
type Shot = { input?: Input; frame: number; themeName?: string };

/** The line's height and the upper edge of the views. */
const RAIL = 121;
const VIEW_TOP = 145;

function _draw({
  input = SUBSCRIPTION_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** Count and sum of every view, as `rows/sum`. */
function _getTotals(shot: Readonly<Shot>): string[] {
  const pattern = /data-view="[^"]*" data-count="(\d+)" data-sum="([^"]*)"/g;
  return [..._draw(shot).matchAll(pattern)].map(([, count, sum]) => {
    return `${count}/${sum}`;
  });
}

function _getWords({
  index,
  input = SUBSCRIPTION_INPUTS.default,
  ...shot
}: Readonly<Shot & { index: number }>): string[] {
  const markup = _draw({ input, ...shot });
  return getViewWords({ markup, input, index }).map(prop("label"));
}

function _getMarked({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): Ink[] {
  return getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
    return data[name] !== undefined;
  });
}

/** Everything painted in and over the column of one view, as text. */
function _getColumn({
  index,
  ...shot
}: Readonly<Shot & { index: number }>): string {
  const { input = SUBSCRIPTION_INPUTS.default } = shot;
  const { left, right } = getViewSides({ input, index });
  const markup = _draw(shot);
  const ink = getPaintedInkFromMarkup(markup).filter((part) => {
    return part.bottom > RAIL + 3 && part.left < right && part.right > left;
  });
  const words = getViewWords({ markup, input, index });
  // Counters of the markup reader, not of the picture.
  return JSON.stringify([ink, words], (key, value: unknown) => {
    return ["paintIndex", "textElementId"].includes(key) ? undefined : value;
  });
}

test("rows, sum and count change on f86 in both views that listen", () => {
  const words = ["2 records", "5 items"];
  timingThemes.forEach((themeName) => {
    [46, 60, 70, 85, 85.75].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const shot = { frame, themeName };
      assert.deepEqual(_getTotals(shot), ["3/10", "3/10", "3/10"], where);
      assert.deepEqual(_getMarked({ name: "data-excluded-row", ...shot }), []);
      assert.ok(_getWords({ index: 0, ...shot }).includes("10 items"), where);
    });
    [86, 86.25, 91, 92, 120, 165].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const shot = { frame, themeName };
      assert.deepEqual(_getTotals(shot), ["2/5", "2/5", "3/10"], where);
      assert.ok(
        _getMarked({ name: "data-excluded-mark", ...shot }).length > 0,
        where,
      );
      [0, 1].forEach((index) => {
        const shown = _getWords({ index, ...shot });
        assert.ok(
          words.every((word) => {
            return shown.includes(word);
          }),
          where,
        );
        assert.ok(!shown.includes("10 items"), where);
      });
      assert.ok(_getWords({ index: 2, ...shot }).includes("3 records"), where);
    });
  });
});

test("the view of its own keeps every pixel from f46 to f165", () => {
  timingThemes.forEach((themeName) => {
    (
      [
        ["default", 2],
        ["changed", 2],
        ["minimum", 1],
        ["dense", 2],
        ["middleFree", 1],
      ] as const
    ).forEach(([name, index]) => {
      const input = SUBSCRIPTION_INPUTS[name];
      const before = _getColumn({ input, index, frame: 46, themeName });
      [52.5, 58, 69, 72, 86, 88.25, 91, 140, 165].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        const now = _getColumn({ input, index, frame, themeName });
        assert.equal(now, before, where);
      });
    });
  });
});

test("the filter never moves", () => {
  timingThemes.forEach((themeName) => {
    const getPill = (frame: number): string => {
      const pill = _getMarked({ name: "data-filter", frame, themeName });
      assert.ok(pill.length > 0, `${themeName} f${frame}`);
      return JSON.stringify(
        pill.map(({ left, top, right, bottom }) => {
          return [left, top, right, bottom];
        }),
      );
    };
    const place = getPill(12);
    [30, 46, 58, 69, 86, 120, 165].forEach((frame) => {
      assert.equal(getPill(frame), place, `${themeName} f${frame}`);
    });
  });
});

test("one pulse sets out on f46 and reaches both views on f69 together", () => {
  const name = "data-pulse";
  timingThemes.forEach((themeName) => {
    getQuarterFrames({ from: 40, to: 80 }).forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const lines = _getMarked({ name, frame, themeName });
      if (frame < 46 || frame >= 76) {
        assert.deepEqual(lines, [], where);
        return;
      }
      const reached = ["one", "two"].filter((id) => {
        return lines.some(({ data, bottom, top, left, right }) => {
          const round = Math.min(bottom - top, right - left) / 2;
          return data[name] === id && bottom - round >= VIEW_TOP - 1e-6;
        });
      });
      assert.ok(reached.length === 0 || reached.length === 2, where);
      if (frame === 69) {
        assert.equal(reached.length, 2, where);
      }
      assert.ok(
        lines.every(({ data }) => {
          return data[name] !== "three";
        }),
        where,
      );
    });
  });
});

test("the ends that were reached stay active, and an open one stays open", () => {
  const getEnds = (shot: Readonly<Shot>): string[] => {
    return [..._draw(shot).matchAll(/data-end="([^"]*)"/g)].map(([, end]) => {
      return end;
    });
  };
  timingThemes.forEach((themeName) => {
    [44, 60, 68.75].forEach((frame) => {
      const ends = getEnds({ frame, themeName });
      assert.deepEqual(ends, ["waiting", "waiting", "open"], themeName);
    });
    [69, 86, 130, 165].forEach((frame) => {
      const ends = getEnds({ frame, themeName });
      assert.deepEqual(ends, ["reached", "reached", "open"], themeName);
    });
  });
  const input = SUBSCRIPTION_INPUTS.middleFree;
  const middle = getEnds({ input, frame: 100 });
  assert.deepEqual(middle, ["reached", "open", "reached"]);
});

test("nothing of a view is there before f13, and all of it by f44", () => {
  timingThemes.forEach((themeName) => {
    [0, 6, 12, 12.75].forEach((frame) => {
      const words = _getWords({ index: 0, frame, themeName });
      assert.deepEqual(words, [], `${themeName} f${frame}`);
    });
    const settled = _draw({ frame: 44, themeName });
    assert.equal(_draw({ frame: 45.75, themeName }), settled, themeName);
  });
});

test("everything stands from f91 until the loop fades", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed", "dense"] as const).forEach((name) => {
      const input = SUBSCRIPTION_INPUTS[name];
      const settled = _draw({ input, frame: 91, themeName });
      [92, 107.25, 130, 165].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        assert.equal(_draw({ input, frame, themeName }), settled, where);
      });
    });
  });
});

test("hidden rows are gone on f86 with number and value, and the rest close up", () => {
  const input = SUBSCRIPTION_INPUTS.changed;
  timingThemes.forEach((themeName) => {
    const before = _getWords({ input, index: 0, frame: 85.75, themeName });
    assert.ok(before.includes("West"), themeName);
    const kept = ["Selected items", "Recorded items", "2", "East", "5"];
    [86, 86.5, 88, 91, 165].forEach((frame) => {
      const words = _getWords({ input, index: 0, frame, themeName });
      assert.deepEqual(
        [...words].sort(),
        [...kept, "5 items", "1 records"].sort(),
        `${themeName} f${frame}`,
      );
      const name = "data-excluded-mark";
      assert.deepEqual(_getMarked({ name, input, frame, themeName }), []);
    });
    const getEast = (index: number): number => {
      const markup = _draw({ input, frame: 91, themeName });
      const word = getViewWords({ markup, input, index }).find(({ label }) => {
        return label === (index === 0 ? "East" : "West");
      });
      assert.ok(word);
      return word.bottom;
    };
    assert.ok(Math.abs(getEast(0) - getEast(2)) < 0.01, themeName);
  });
});

test("a category that every row has changes no total", () => {
  const input = SUBSCRIPTION_INPUTS.allMatch;
  [85, 86, 150].forEach((frame) => {
    assert.deepEqual(_getTotals({ input, frame }), ["3/10", "3/10", "3/10"]);
    assert.deepEqual(
      _getMarked({ name: "data-excluded-mark", input, frame }),
      [],
    );
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 44, 86, 60, 12, 91, 69, 85, 179, 0, 113];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: SUBSCRIPTION_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
