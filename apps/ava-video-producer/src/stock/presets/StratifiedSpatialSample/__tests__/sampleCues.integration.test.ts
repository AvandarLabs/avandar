import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { SAMPLE_INPUTS, sampleStage } from "./sampleStage";
import type { Input } from "../StratifiedSpatialSample.schema";

type Shot = { input?: Input; frame: number; themeName?: string };
type Named = Shot & { name: string };

const { draw, timingThemes } = sampleStage;
const VISIBLE = 0.02;

function _draw({
  input = SAMPLE_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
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

/** The counts and fractions over the map, by part. */
function _getPartFigures(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot))
    .filter(({ label, top }) => {
      return /^\d+( \/ \d+)?$/.test(label) && top > 120 && top < 156;
    })
    .sort((one, other) => {
      return one.left - other.left;
    })
    .map(({ label }) => {
      return label;
    });
}

/** Two trees name their textures differently. */
function _getMarkupWithoutIds(markup: string): string {
  return markup.replace(/(id="|url\(#)[^-")]*-/g, "$1-");
}

test("before the first part is sampled all sites look alike and none is counted as selected", () => {
  timingThemes.forEach((themeName) => {
    [0, 14, 30, 39, 39.75].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      ["data-site-ring", "data-site-row-ring"].forEach((name) => {
        assert.deepEqual(_getInk({ name, frame, themeName }), [], where);
      });
      const labels = _getLabels({ frame, themeName });
      assert.ok(
        !labels.some((label) => {
          return label.includes("/") || label.startsWith("Site ");
        }),
        `${where} ${labels}`,
      );
    });
    const markup = _draw({ frame: 14, themeName });
    assert.equal(markup.match(/data-map-site=/g)?.length, 5, themeName);
    assert.deepEqual(_getPartFigures({ frame: 14, themeName }), ["3", "2"]);
    assert.deepEqual(_getPartFigures({ frame: 39, themeName }), ["3", "2"]);
  });
});

test("borders and textures divide the map before anything is selected", () => {
  timingThemes.forEach((themeName) => {
    const name = "data-stratum-boundary";
    assert.deepEqual(_getInk({ name, frame: 11.75, themeName }), []);
    assert.deepEqual(_getIds({ name, frame: 13, themeName }), ["e", "w"]);
    const markup = _draw({ frame: 39, themeName });
    const textures = [
      ...markup.matchAll(
        /data-stratum-texture="[^"]*"[^>]*fill="url\(#([^)]+)\)"/g,
      ),
    ].map(([, texture]) => {
      return texture;
    });
    assert.equal(new Set(textures).size, 2, themeName);
    // The key and the rows show the texture that the map has.
    const uses = markup.match(/fill="url\(#[^)]+\)"/g) ?? [];
    assert.equal(uses.length, 2 + 2 + 5, themeName);
    assert.equal(new Set(uses).size, 2, themeName);
  });
});

test("each part gets one slot: its rings, its rows and at the end its fraction", () => {
  timingThemes.forEach((themeName) => {
    const getRings = (frame: number): string[] => {
      return _getIds({ name: "data-site-ring", frame, themeName });
    };
    const getRows = (frame: number): string[] => {
      return _getIds({ name: "data-site-row-ring", frame, themeName });
    };
    const getFigures = (frame: number): string[] => {
      return _getPartFigures({ frame, themeName });
    };
    assert.deepEqual(getRings(40), ["a"], themeName);
    assert.deepEqual(getRows(45.75), [], themeName);
    assert.deepEqual(getRows(46), ["a"], themeName);
    assert.deepEqual(getFigures(54.75), ["3", "2"], themeName);
    assert.deepEqual(getFigures(56), ["1 / 3", "2"], themeName);
    assert.deepEqual(getRings(55.75), ["a"], themeName);
    assert.deepEqual(getRings(56), ["a", "d"], themeName);
    assert.deepEqual(getFigures(70.75), ["1 / 3", "2"], themeName);
    assert.deepEqual(getFigures(72), ["1 / 3", "1 / 2"], themeName);
    assert.deepEqual(getFigures(165), ["1 / 3", "1 / 2"], themeName);
  });
});

test("four parts take four equal slots", () => {
  const input = SAMPLE_INPUTS.dense;
  [
    { frame: 40, rings: 3, figures: ["3", "3", "3", "3"] },
    { frame: 56, rings: 6, figures: ["3 / 3", "3", "3", "3"] },
    { frame: 72, rings: 8, figures: ["3 / 3", "3 / 3", "3", "3"] },
    { frame: 88, rings: 8, figures: ["3 / 3", "3 / 3", "2 / 3", "3"] },
    { frame: 104, rings: 8, figures: ["3 / 3", "3 / 3", "2 / 3", "0 / 3"] },
  ].forEach(({ frame, rings, figures }) => {
    const ids = _getIds({ name: "data-site-ring", input, frame });
    assert.equal(ids.length, rings, `f${frame}`);
    assert.deepEqual(_getPartFigures({ input, frame }), figures, `f${frame}`);
  });
});

test("the border of the part that is being sampled is the heavy one", () => {
  const getActive = (frame: number): string[] => {
    return _getIds({ name: "data-active-stratum", frame });
  };
  assert.deepEqual(getActive(39.75), []);
  assert.deepEqual(getActive(40), ["w"]);
  assert.deepEqual(getActive(55.75), ["w"]);
  assert.deepEqual(getActive(56), ["e"]);
  assert.deepEqual(getActive(72), []);
  assert.deepEqual(getActive(165), []);
});

test("a part without a selected site still ends its slot with 0 of all", () => {
  const input = SAMPLE_INPUTS.changed;
  assert.deepEqual(_getPartFigures({ input, frame: 70 }), ["1 / 3", "2"]);
  assert.deepEqual(_getPartFigures({ input, frame: 72 }), ["1 / 3", "0 / 2"]);
  assert.deepEqual(_getIds({ name: "data-site-ring", input, frame: 165 }), [
    "a",
  ]);
});

test("all three totals come whole on one frame and never count up", () => {
  const COUNTS = {
    default: ["2", "5", "3"],
    changed: ["1", "5", "4"],
    dense: ["8", "12", "4"],
    minimum: ["1", "4", "3"],
  };
  timingThemes.forEach((themeName) => {
    Object.entries(COUNTS).forEach(([name, counts]) => {
      const input = SAMPLE_INPUTS[name as keyof typeof COUNTS];
      const getTotals = (frame: number): string[] => {
        return getWordsFromMarkup(_draw({ input, frame, themeName }))
          .filter(({ label, top }) => {
            return /^\d+$/.test(label) && top > 490;
          })
          .map(({ label }) => {
            return label;
          });
      };
      const where = `${themeName} ${name}`;
      assert.deepEqual(getTotals(103.75), [], where);
      [104, 108, 116, 130, 165].forEach((frame) => {
        assert.deepEqual(getTotals(frame), counts, `${where} f${frame}`);
      });
    });
  });
});

test("no line leaves the part of its site, and none is in the accent", () => {
  [40, 72, 120].forEach((frame) => {
    const input = SAMPLE_INPUTS.scattered;
    const [ring] = _getInk({ name: "data-site-ring", frame: 120 });
    const lines = _getInk({ name: "data-site-line", input, frame });
    lines.forEach(({ left, right, color }) => {
      assert.notEqual(color, ring.color);
      [190, 310, 430].forEach((border) => {
        assert.ok(right <= border || left >= border, `${left} ${right}`);
      });
    });
  });
});

test("two sites on one point have one anchor and two rows", () => {
  const input = SAMPLE_INPUTS.sharedPoint;
  const markup = _draw({ input, frame: 120 });
  assert.equal(markup.match(/data-site-anchor=/g)?.length, 4);
  assert.equal(markup.match(/data-site=/g)?.length, 5);
  assert.equal(markup.match(/data-map-site=/g)?.length, 5);
  assert.deepEqual(_getIds({ name: "data-site-ring", input, frame: 120 }), [
    "a",
    "d",
  ]);
});

test("the names switch hides names only", () => {
  const { default: off } = SAMPLE_INPUTS;
  const on = { ...off, showUnselectedLabels: true };
  const getSiteNames = (shot: Readonly<Shot>): string[] => {
    return _getLabels(shot).filter((label) => {
      return label.startsWith("Site ");
    });
  };
  const ALL = ["Site A", "Site B", "Site C", "Site D", "Site E"];
  assert.deepEqual(getSiteNames({ input: on, frame: 14 }), ALL);
  assert.deepEqual(getSiteNames({ input: off, frame: 39 }), []);
  assert.deepEqual(getSiteNames({ input: off, frame: 46 }), ["Site A"]);
  assert.deepEqual(getSiteNames({ input: off, frame: 120 }), [
    "Site A",
    "Site D",
  ]);
  [14, 60, 120].forEach((frame) => {
    assert.deepEqual(
      getPaintedInkFromMarkup(_draw({ input: on, frame })),
      getPaintedInkFromMarkup(_draw({ input: off, frame })),
      `f${frame}`,
    );
  });
});

test("sites and their numbers never move", () => {
  const getPlaces = (frame: number) => {
    return _getInk({ name: "data-site-anchor", frame });
  };
  const start = getPlaces(14);
  assert.ok(start.length >= 5);
  [39, 56, 72, 104, 165].forEach((frame) => {
    assert.deepEqual(getPlaces(frame), start, `f${frame}`);
  });
});

test("the picture is settled by f150 at tempo 0.8 and holds to the end", () => {
  const settled = _draw({ frame: 120 });
  [135, 150, 165, 179].forEach((frame) => {
    assert.equal(_draw({ frame }), settled, `f${frame}`);
  });
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 47, 90, 71, 12, 104, 60, 39, 179, 0, 103, 56];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input = SAMPLE_INPUTS.default;
    const element = sampleStage.makeElement({ frame, input });
    const [seeked, fresh] = [
      await tree.draw(element),
      await tree.drawFresh(element),
    ].map(_getMarkupWithoutIds);
    assert.equal(seeked, fresh);
  }, Promise.resolve());
});
