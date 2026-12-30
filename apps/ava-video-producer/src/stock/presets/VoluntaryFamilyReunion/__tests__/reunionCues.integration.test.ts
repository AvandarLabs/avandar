import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getUnion,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawReunion,
  getMarkedInk,
  getPeople,
  getPlaces,
  REUNION_INPUT_NAMES,
  REUNION_INPUTS,
  reunionStage,
  type Shot,
} from "./reunionStage";

const { timingThemes } = reunionStage;
const { heading, acceptance } = REUNION_INPUTS.default.invitationLabels;

function _countWords({
  text,
  ...shot
}: Shot & Readonly<{ text: string }>): number {
  return getWordsFromMarkup(drawReunion(shot)).filter(({ label }) => {
    return label === text;
  }).length;
}

function _countMarks(shot: Shot): number {
  const marks = getMarkedInk({
    markup: drawReunion(shot),
    name: "data-acceptance-mark",
  });
  return new Set(
    marks.map(({ data }) => {
      return data["data-invitation"];
    }),
  ).size;
}

test("each card changes from the proposal to the answer on its own contact", () => {
  const steps = [
    { frame: 20, accepted: 0 },
    { frame: 35, accepted: 0 },
    { frame: 35.75, accepted: 0 },
    { frame: 36, accepted: 1 },
    { frame: 53, accepted: 1 },
    { frame: 53.75, accepted: 1 },
    { frame: 54, accepted: 2 },
    { frame: 70, accepted: 2 },
    { frame: 150, accepted: 2 },
  ];
  timingThemes.forEach((themeName) => {
    steps.forEach(({ frame, accepted }) => {
      const shot = { frame, themeName };
      const where = `${themeName} f${frame}`;
      const states = drawReunion(shot).match(/data-accepted="true"/g) ?? [];
      assert.equal(states.length, accepted, where);
      assert.equal(_countMarks(shot), accepted, where);
      assert.equal(_countWords({ ...shot, text: acceptance }), accepted, where);
      assert.equal(
        _countWords({ ...shot, text: heading }),
        2 - accepted,
        where,
      );
    });
  });
});

test("an answer without words leaves the group's name and the check", () => {
  const input = REUNION_INPUTS.silent;
  const labels = getWordsFromMarkup(drawReunion({ frame: 150, input })).map(
    ({ label }) => {
      return label;
    },
  );
  assert.deepEqual(labels.sort(), [
    "Example community meeting place",
    "Example family group A",
    "Example family group B",
    "Fictional reunion. Schematic setting.",
  ]);
  assert.equal(_countMarks({ frame: 150, input }), 2);
});

test("the hand is on the check when the card changes, and away by f58", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    timingThemes.forEach((themeName) => {
      [36, 54].forEach((frame, group) => {
        const where = `${themeName} ${name} f${frame}`;
        const markup = drawReunion({ frame, input, themeName });
        const hand = getUnion(
          getMarkedInk({ markup, name: "data-accepting-hand" }),
        );
        const mark = getUnion(
          getMarkedInk({ markup, name: "data-acceptance-mark" }).filter(
            ({ data }) => {
              return data["data-invitation"] === input.groups[group].id;
            },
          ),
        );
        assert.ok(hand && mark && isOverlapping(hand, mark), where);
      });
      const rested = drawReunion({ frame: 58, input, themeName });
      assert.doesNotMatch(rested, /data-accepting-hand/);
      assert.equal(rested, drawReunion({ frame: 70.75, input, themeName }));
    });
  });
});

test("nobody takes a step before both have agreed, and all arrive on f108", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const where = `${themeName} ${name}`;
      const read = (frame: number): number[] => {
        return getPlaces({ frame, input, themeName });
      };
      const [start, end] = [read(12), read(150)];
      [36, 54, 58, 70, 70.75].forEach((frame) => {
        assert.deepEqual(read(frame), start, `${where} f${frame}`);
      });
      assert.notDeepEqual(read(72), start, where);
      assert.notDeepEqual(read(107), end, where);
      assert.deepEqual(read(108), end, where);
    });
  });
});

test("everybody walks forward and comes to rest without a jump", () => {
  const input = REUNION_INPUTS.dense;
  timingThemes.forEach((themeName) => {
    const frames = getQuarterFrames({ from: 70, to: 109 });
    const rows = frames.map((frame) => {
      return getPlaces({ frame, input, themeName });
    });
    rows[0].forEach((start, person) => {
      const way = Math.sign(rows[rows.length - 1][person] - start);
      const steps = rows.slice(1).map((row, index) => {
        return way * (row[person] - rows[index][person]);
      });
      const where = `${themeName} person ${person}`;
      assert.ok(Math.min(...steps) >= -1e-9, where);
      const taken = steps.filter((step) => {
        return step > 1e-6;
      });
      const [before, last] = taken.slice(-2);
      assert.ok(last <= 1.5 * before + 0.5, `${where} ${before} ${last}`);
    });
  });
});

test("the greeting waits for the last arrival and is done by f119", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const where = `${themeName} ${name}`;
      const draw = (frame: number): string => {
        return drawReunion({ frame, input, themeName });
      };
      const getArms = (frame: number) => {
        return getPeople({ markup: draw(frame) }).map(({ x, arms }) => {
          return arms.map((arm) => {
            return arm.map((corner) => {
              return [
                Math.round((corner.x - x) * 1000),
                Math.round(corner.y * 1000),
              ];
            });
          });
        });
      };
      assert.deepEqual(getArms(108.5), getArms(70), where);
      assert.notDeepEqual(getArms(110), getArms(70), where);
      const settled = draw(119);
      [125.5, 150, 166].forEach((frame) => {
        assert.equal(draw(frame), settled, `${where} f${frame}`);
      });
    });
  });
});

test("everybody shows two arms apart from the body on every frame", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    Array.from({ length: 140 }, (_, frame) => {
      const people = getPeople({ markup: drawReunion({ frame, input }) });
      people.forEach(({ id, x, arms }) => {
        const where = `${name} ${id} f${frame}`;
        assert.equal(arms.length, 2, where);
        const [first, second] = arms.map((arm) => {
          return arm[arm.length - 1].x - x;
        });
        assert.ok(Math.abs(first) >= 8 && Math.abs(second) >= 8, where);
        assert.ok(first * second < 0, where);
      });
    });
  });
});

test("each arm keeps its own hand on every frame", () => {
  REUNION_INPUT_NAMES.forEach((name) => {
    const input = REUNION_INPUTS[name];
    getQuarterFrames({ from: 12, to: 119 }).forEach((frame) => {
      const markup = drawReunion({ frame, input });
      const members = markup.split("<g data-member=").slice(1);
      getPeople({ markup }).forEach(({ id, arms }, index) => {
        const dots = [
          ...members[index].matchAll(
            /<circle[^>]*?cx="([^"]*)"[^>]*?cy="([^"]*)"[^>]*? r="3"/g,
          ),
        ].map(([, x, y]) => {
          return `${Number(x).toFixed(2)} ${Number(y).toFixed(2)}`;
        });
        const ends = arms.map((arm) => {
          const { x, y } = arm[arm.length - 1];
          return `${x.toFixed(2)} ${y.toFixed(2)}`;
        });
        assert.deepEqual(dots.sort(), ends.sort(), `${name} ${id} f${frame}`);
      });
    });
  });
});
