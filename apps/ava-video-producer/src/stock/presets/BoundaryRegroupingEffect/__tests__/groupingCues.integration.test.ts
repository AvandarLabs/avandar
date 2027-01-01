import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { GROUPING_INPUTS, groupingStage } from "./groupingStage";
import { listWordOpacities } from "./listWordOpacities";
import type { Input } from "../BoundaryRegroupingEffect.schema";

const { draw, makeElement, timingThemes } = groupingStage;
type Shot = { input?: Input; frame: number; themeName?: string };

function _draw({
  input = GROUPING_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

/** The painted borders of one grouping. */
function _getBorders({
  grouping,
  ...shot
}: Readonly<Shot & { grouping: 0 | 1 }>): Ink[] {
  return getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
    return (
      data["data-seam-partition"] === String(grouping) &&
      data["data-zone-outline"] !== undefined
    );
  });
}

/** What one kind of mark paints, to compare one frame with another. */
function _getCells(shot: Readonly<Shot>): string[] {
  return _draw(shot).match(/<rect[^>]*data-atomic-cell[^>]*>/g) ?? [];
}

function _getPlacedWords(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label, left, top }) => {
    return [label, left, top].join(" ");
  });
}

const FIRST_VALUE = "15 per 100";
const NEXT_VALUES = ["20 per 100", "10 per 100"];

test("both values of the next table can be read on the frame they come", () => {
  timingThemes.forEach((themeName) => {
    const listValues = (frame: number): number[] => {
      return listWordOpacities(_draw({ frame, themeName }))
        .filter(({ label }) => {
          return NEXT_VALUES.includes(label);
        })
        .map(({ opacity }) => {
          return opacity;
        });
    };
    assert.deepEqual(listValues(88.75), [], themeName);
    const values = listValues(89);
    assert.equal(values.length, NEXT_VALUES.length, themeName);
    assert.ok(Math.min(...values) >= 0.9, `${themeName} ${values}`);
  });
});

test("squares, their values and the totals are the same on every frame", () => {
  const fixed = [
    "Cell A",
    "3 / 10",
    "0 / 10",
    "6",
    "40",
    "records",
    "residents",
  ];
  timingThemes.forEach((themeName) => {
    const cells = _getCells({ frame: 12, themeName });
    assert.equal(cells.length, 4);
    const placed = _getPlacedWords({ frame: 12, themeName }).filter((word) => {
      return fixed.some((label) => {
        return word.startsWith(`${label} `);
      });
    });
    assert.ok(placed.length >= fixed.length);
    [50, 66, 78, 88, 89, 165].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      assert.deepEqual(_getCells({ frame, themeName }), cells, where);
      const words = _getPlacedWords({ frame, themeName });
      placed.forEach((word) => {
        assert.ok(words.includes(word), `${where}: ${word}`);
      });
    });
  });
});

test("the first borders fade where they stand and are gone by f66", () => {
  const getPlace = (shot: Readonly<Shot>) => {
    const box = getUnion(_getBorders({ ...shot, grouping: 0 }));
    return box && [box.left, box.top, box.right, box.bottom].map(Math.round);
  };
  timingThemes.forEach((themeName) => {
    const first = getPlace({ frame: 12, themeName });
    assert.ok(first, themeName);
    const getOpacity = (frame: number) => {
      return _getBorders({ frame, themeName, grouping: 0 })[0]?.opacity ?? 0;
    };
    assert.equal(getOpacity(42.75), 1, themeName);
    Array.from({ length: 24 }, (_, index) => {
      return 42 + index;
    }).forEach((frame) => {
      const place = getPlace({ frame, themeName });
      assert.ok(
        !place || place.join() === first.join(),
        `${themeName} ${frame}`,
      );
      assert.ok(getOpacity(frame + 1) <= getOpacity(frame), themeName);
    });
    assert.equal(getOpacity(66), 0, themeName);
  });
  const early = _getBorders({ frame: 47, grouping: 0 })[0].opacity;
  assert.ok(early < 1 && early > 0, `${early}`);
});

test("the next borders are drawn on their own edges from f67 to f88", () => {
  const { holedGrid } = GROUPING_INPUTS;
  timingThemes.forEach((themeName) => {
    const shot = { input: holedGrid, themeName, grouping: 1 as const };
    assert.deepEqual(_getBorders({ ...shot, frame: 66.75 }), [], themeName);
    assert.ok(_getBorders({ ...shot, frame: 67 }).length > 0, themeName);
    const done = getUnion(_getBorders({ ...shot, frame: 88 }))!;
    const lengths = Array.from({ length: 22 }, (_, index) => {
      const ink = _getBorders({ ...shot, frame: 67 + index });
      const box = getUnion(ink)!;
      assert.ok(
        box.left >= done.left - 0.5 && box.right <= done.right + 0.5,
        `${themeName} f${67 + index}`,
      );
      return ink.reduce((sum, { left, right, top, bottom }) => {
        return sum + (right - left) + (bottom - top);
      }, 0);
    });
    lengths.slice(1).forEach((length, index) => {
      assert.ok(length >= lengths[index] - 1e-6, `${themeName} ${index}`);
    });
  });
});

test("table two has a title and names at f67 and no number before f89", () => {
  timingThemes.forEach((themeName) => {
    const before = _getLabels({ frame: 66.75, themeName });
    ["North and south", "North", "South", ...NEXT_VALUES].forEach((label) => {
      assert.ok(!before.includes(label), `${themeName} ${label}`);
    });
    [67, 80, 88, 88.75].forEach((frame) => {
      const labels = _getLabels({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.ok(labels.includes("North and south"), where);
      ["4 / 20", "2 / 20", ...NEXT_VALUES].forEach((label) => {
        assert.ok(!labels.includes(label), `${where}: ${label}`);
      });
    });
    const at89 = _getLabels({ frame: 89, themeName });
    ["4 / 20", "2 / 20", ...NEXT_VALUES].forEach((label) => {
      assert.ok(at89.includes(label), `${themeName} ${label}`);
    });
  });
});

test("table one keeps 15 and 15 in place beside table two", () => {
  timingThemes.forEach((themeName) => {
    const getFirst = (frame: number) => {
      return _getPlacedWords({ frame, themeName }).filter((word) => {
        return ["West", "East", "3 / 20", FIRST_VALUE].some((label) => {
          return word.startsWith(label);
        });
      });
    };
    const first = getFirst(12);
    assert.ok(first.length >= 6, themeName);
    [55, 88, 89, 165].forEach((frame) => {
      assert.deepEqual(getFirst(frame), first, `${themeName} f${frame}`);
    });
  });
});

test("the borders answer the numbers once and then everything rests", () => {
  const getWeight = (frame: number) => {
    const [ink] = _getBorders({ frame, grouping: 1 });
    return Math.min(ink.right - ink.left, ink.bottom - ink.top);
  };
  assert.ok(getWeight(94) > getWeight(88) + 0.5);
  assert.ok(Math.abs(getWeight(99) - getWeight(88)) < 1e-6);
  timingThemes.forEach((themeName) => {
    assert.equal(
      _draw({ frame: 100, themeName }),
      _draw({ frame: 165, themeName }),
      themeName,
    );
  });
});

test("records and people are added up before they are divided", () => {
  const getValues = (input: Input) => {
    return [..._draw({ input, frame: 120 }).matchAll(/data-value="([^"]+)"/g)]
      .map(([, value]) => {
        return Number(value);
      })
      .slice(-2);
  };
  assert.deepEqual(getValues(GROUPING_INPUTS.changed), [7, 0]);
  assert.deepEqual(getValues(GROUPING_INPUTS.changedRates), [700 / 26, 0]);
  const labels = _getLabels({ input: GROUPING_INPUTS.changed, frame: 120 });
  assert.ok(labels.includes("7") && labels.includes("28"));
  assert.ok(!labels.includes("7 / 25"));
  assert.ok(!labels.join().includes("per"));
});

test("each row shows its own cells, also where both groupings share IDs", () => {
  const markup = _draw({ input: GROUPING_INPUTS.holedGrid, frame: 120 });
  const footprints = [
    ...markup.matchAll(/data-footprint-cells="([^"]*)"/g),
  ].map(([, cells]) => {
    return cells;
  });
  assert.deepEqual(footprints, ["0,1,2,3,6", "5,7,8", "0,1,2", "5,8", "3,6,7"]);
  assert.doesNotMatch(markup, /data-atomic-cell="4"/);
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 42, 89, 88, 12, 66, 67, 94, 179, 0, 55, 80];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: GROUPING_INPUTS.holedGrid });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
