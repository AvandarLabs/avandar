import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  CATCHMENT_INPUTS,
  catchmentStage,
  getMarkupWithoutMask,
} from "./catchmentStage";
import type { Input } from "../CatchmentUnionGaps.schema";

type Shot = { input?: Input; frame: number; themeName?: string };
type Named = Shot & { name: string };

const { draw, timingThemes } = catchmentStage;
const VISIBLE = 0.02;

/** A frame without its mask, which the helpers that read words refuse. */
function _draw({
  input = CATCHMENT_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return getMarkupWithoutMask(draw({ input, ...shot }));
}

/** Two trees name their clips differently. */
function _getMarkupWithoutIds(markup: string): string {
  return markup.replace(/(id="|url\(#)[^-")]*-/g, "$1-");
}

function _getInk({ name, ...shot }: Readonly<Named>): Ink[] {
  return getPaintedInkFromMarkup(_draw(shot)).filter(({ data, opacity }) => {
    return data[name] !== undefined && opacity > VISIBLE;
  });
}

/** The values of a `data-*` name among what can be seen. */
function _getIds(named: Readonly<Named>): string[] {
  const ids = _getInk(named).map(({ data }) => {
    return data[named.name];
  });
  return [...new Set(ids)].sort();
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

/** Stage frames from one to another, four to a frame. */
function _getQuarters({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: (to - from) * 4 + 1 }, (_, step) => {
    return from + step / 4;
  });
}

function _makeAreas(count: number): Input {
  return {
    ...CATCHMENT_INPUTS.default,
    catchments: CATCHMENT_INPUTS.dense.catchments
      .slice(0, count)
      .map((catchment, index) => {
        return { ...catchment, id: `area-${index}`, label: `Area ${index}` };
      }),
  };
}

test("the areas come one after another in equal slots, in the authored order", () => {
  timingThemes.forEach((themeName) => {
    [1, 2, 3, 4].forEach((count) => {
      const input = _makeAreas(count);
      Array.from({ length: count }, (_, index) => {
        return Math.floor(12 + (index * 27) / count);
      }).forEach((cue, index) => {
        const where = `${themeName} ${count} areas, area ${index}`;
        const name = "data-catchment-outline";
        const getCount = (frame: number): number => {
          return _getIds({ name, input, frame, themeName }).length;
        };
        assert.equal(getCount(cue - 0.25), index, `${where} before`);
        assert.equal(getCount(cue + 1), index + 1, `${where} after`);
      });
    });
  });
});

test("until the first area answers, every home looks alike and nothing is counted", () => {
  timingThemes.forEach((themeName) => {
    [0, 14, 30, 38, 39.75].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      [
        "data-area-answer",
        "data-covered-mark",
        "data-uncovered-emphasis",
        "data-union-fill",
        "data-covered",
      ].forEach((name) => {
        assert.deepEqual(
          _getInk({ name, frame, themeName }),
          [],
          `${where} ${name}`,
        );
      });
      const homes = _getInk({ name: "data-map-home", frame, themeName });
      assert.equal(
        new Set(
          homes.map(({ color }) => {
            return color;
          }),
        ).size,
        2,
        `${where} one card and one line color`,
      );
    });
  });
});

test("both areas answer on the one badge of the home that is in both", () => {
  timingThemes.forEach((themeName) => {
    const getAnswers = (frame: number) => {
      return _getInk({ name: "data-area-answer", frame, themeName });
    };
    const getIds = (frame: number): string[] => {
      return _getIds({ name: "data-area-answer", frame, themeName });
    };
    assert.deepEqual(getIds(40), ["west"], themeName);
    assert.deepEqual(getIds(47.75), ["west"], themeName);
    assert.deepEqual(getIds(48), ["east", "west"], themeName);
    assert.deepEqual(getIds(71.75), ["east", "west"], themeName);
    assert.deepEqual(getIds(72), [], themeName);
    assert.ok(
      getAnswers(60).every(({ data, opacity }) => {
        return data["data-map-home"] === "b" && opacity >= 0.9;
      }),
      themeName,
    );
  });
  // One badge for the home, not one per area.
  const markup = _draw({ frame: 60 });
  assert.equal(markup.match(/data-map-home="b"/g)?.length, 1);
});

test("three and four areas answer in two pairs, none in a quiet hold", () => {
  const getIds = (shot: Readonly<Shot>): string[] => {
    return _getIds({ name: "data-area-answer", ...shot });
  };
  const [three, four] = [_makeAreas(3), _makeAreas(4)];
  const both = {
    ...three,
    households: three.households.map((home, index) => {
      return index === 0 ? { ...home, x: 50, y: 50 } : home;
    }),
  };
  assert.deepEqual(getIds({ input: both, frame: 40 }), ["area-0", "area-1"]);
  assert.deepEqual(getIds({ input: both, frame: 48 }), [
    "area-0",
    "area-1",
    "area-2",
  ]);
  const allFour = { ...four, households: both.households };
  assert.deepEqual(getIds({ input: allFour, frame: 40 }), ["area-0", "area-1"]);
  assert.equal(getIds({ input: allFour, frame: 48 }).length, 4);
  [CATCHMENT_INPUTS.changed, CATCHMENT_INPUTS.nothingCovered].forEach(
    (input) => {
      [40, 48, 60, 71].forEach((frame) => {
        assert.deepEqual(getIds({ input, frame }), []);
      });
    },
  );
});

test("one common fill comes in after the answers and is whole before the marks", () => {
  timingThemes.forEach((themeName) => {
    const getFill = (frame: number) => {
      return _getInk({ name: "data-union-fill", frame, themeName });
    };
    assert.deepEqual(getFill(55.75), [], themeName);
    assert.equal(getFill(58).length, 1, themeName);
    assert.equal(getFill(71)[0].opacity, getFill(165)[0].opacity, themeName);
    // Nothing else shades the areas, so no overlap is darker.
    [30, 50, 64, 165].forEach((frame) => {
      const markup = _draw({ frame, themeName });
      const shaded = markup.match(/<polygon[^>]*fill-opacity/g) ?? [];
      assert.deepEqual(shaded, [], `${themeName} f${frame}`);
    });
  });
  const markup = draw({ input: CATCHMENT_INPUTS.default, frame: 165 });
  assert.match(markup, /data-union-fill=""[^>]*mask="url\(#[^)]+-union\)"/);
});

test("covered homes are marked first, then the homes outside, on map and list at once", () => {
  timingThemes.forEach((themeName) => {
    const getMarks = (mark: { name: string; frame: number }): string[] => {
      return _getIds({ ...mark, themeName });
    };
    const covered = ["list-a", "list-b", "list-c", "map-a", "map-b", "map-c"];
    assert.deepEqual(
      getMarks({ name: "data-covered-mark", frame: 71.75 }),
      [],
      themeName,
    );
    assert.deepEqual(
      getMarks({ name: "data-covered-mark", frame: 72 }),
      covered,
      themeName,
    );
    assert.deepEqual(
      getMarks({ name: "data-covered-mark", frame: 165 }),
      covered,
      themeName,
    );
    assert.deepEqual(
      getMarks({ name: "data-outside-mark", frame: 87.75 }),
      [],
      themeName,
    );
    assert.deepEqual(getMarks({ name: "data-outside-mark", frame: 88 }), [
      "list-d",
      "map-d",
    ]);
    assert.deepEqual(getMarks({ name: "data-outside-mark", frame: 165 }), [
      "list-d",
      "map-d",
    ]);
  });
});

test("the outside mark is hatched only when the input asks for it", () => {
  const { default: input } = CATCHMENT_INPUTS;
  const getHatch = (gapEmphasis: Input["gapEmphasis"]) => {
    return _getInk({
      name: "data-outside-hatch",
      input: { ...input, gapEmphasis },
      frame: 120,
    });
  };
  assert.deepEqual(getHatch("outline"), []);
  assert.ok(getHatch("hatch").length >= 2);
});

test("three totals come whole on one frame, each with its unit", () => {
  timingThemes.forEach((themeName) => {
    assert.ok(!_draw({ frame: 105.75, themeName }).includes("data-covered="));
    [106, 120, 165].forEach((frame) => {
      const markup = _draw({ frame, themeName });
      assert.match(markup, /data-covered="3" data-denominator="4"/);
      const totals = getWordsFromMarkup(markup).filter(({ top }) => {
        return top > 484;
      });
      const labels = totals.map(({ label }) => {
        return label;
      });
      const where = `${themeName} f${frame}`;
      ["3", "1", "4"].forEach((count) => {
        assert.ok(labels.includes(count), `${where} ${count}`);
      });
      const units = labels.filter((label) => {
        return label === "households";
      });
      assert.equal(units.length, 3, where);
    });
  });
  const early = _getLabels({ frame: 105 }).filter((label) => {
    return label === "households";
  });
  assert.deepEqual(early, []);
});

test("every input counts what its map shows", () => {
  const COUNTS = {
    default: "3 4",
    members: "6 8",
    changed: "5 8",
    nothingCovered: "0 4",
    dense: "12 12",
    minimum: "2 2",
    scattered: "2 12",
  };
  Object.entries(COUNTS).forEach(([name, counts]) => {
    const [covered, all] = counts.split(" ");
    const input = CATCHMENT_INPUTS[name as keyof typeof CATCHMENT_INPUTS];
    const markup = _draw({ input, frame: 120 });
    const wanted = `data-covered="${covered}" data-denominator="${all}"`;
    assert.ok(markup.includes(wanted), name);
    const labels = _getLabels({ input, frame: 120 });
    const rest = String(Number(all) - Number(covered));
    [covered, all, rest].forEach((count) => {
      assert.ok(labels.includes(count), `${name} ${count}`);
    });
  });
});

test("switched off, the own outlines leave with the common fill", () => {
  const input = {
    ...CATCHMENT_INPUTS.default,
    showOriginalOutlines: false,
  };
  const name = "data-catchment-outline";
  const before = _getInk({ name, input, frame: 50 });
  assert.deepEqual(before, _getInk({ name, frame: 50 }));
  assert.ok(before.length > 0);
  assert.deepEqual(_getInk({ name, input, frame: 72 }), []);
  assert.deepEqual(_getIds({ name, frame: 165 }), ["east", "west"]);
});

test("homes and their numbers never move", () => {
  const getPlaces = (frame: number) => {
    return _getInk({ name: "data-home-anchor", frame }).map(
      ({ left, top, color }) => {
        return { left, top, color };
      },
    );
  };
  const start = getPlaces(14);
  assert.equal(start.length, 4);
  [39, 56, 72, 106, 165].forEach((frame) => {
    assert.deepEqual(getPlaces(frame), start, `f${frame}`);
  });
});

test("the picture is settled by f150 at tempo 0.8 and holds to the end", () => {
  const settled = _draw({ frame: 122 });
  [135, 150, 165, 179].forEach((frame) => {
    assert.equal(_draw({ frame }), settled, `f${frame}`);
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 47, 90, 71, 12, 106, 60, 39, 179, 0, 105, 56];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = CATCHMENT_INPUTS.default;
    const element = catchmentStage.makeElement({ frame, input });
    const [seeked, fresh] = [
      await tree.draw(element),
      await tree.drawFresh(element),
    ].map(_getMarkupWithoutIds);
    assert.equal(seeked, fresh);
  }, Promise.resolve());
});

test("nothing paints at a quarter frame before its cue", () => {
  const CUES = {
    "data-area-answer": 40,
    "data-union-fill": 56,
    "data-covered-mark": 72,
    "data-outside-mark": 88,
    "data-covered": 106,
  };
  Object.entries(CUES).forEach(([name, cue]) => {
    _getQuarters({ from: cue - 3, to: cue - 0.25 }).forEach((frame) => {
      assert.ok(
        !_draw({ frame }).includes(`${name}="`) ||
          _getInk({ name, frame }).length === 0,
        `${name} f${frame}`,
      );
    });
    assert.ok(_draw({ frame: cue + 1 }).includes(`${name}="`), name);
  });
});
