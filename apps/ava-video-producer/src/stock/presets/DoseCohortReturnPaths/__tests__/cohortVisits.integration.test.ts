import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  COHORT_INPUTS,
  cohortStage,
  getColumnCenter,
  getFractionsFromMarkup,
  getLook,
  getPeopleFromMarkup,
  getWindowsFromInput,
  TIMING_THEMES,
} from "./cohortStage";
import type { Input } from "../DoseCohortReturnPaths.schema";

const { draw } = cohortStage;
const BASELINE_X = 285;
/** A person stands within this of the center of a visit. */
const CELL_REACH = 22;

type InputName = keyof typeof COHORT_INPUTS;
const NAMES = Object.keys(COHORT_INPUTS) as InputName[];
/** The input with the least time for each visit. */
const DENSEST: InputName[] = ["dense"];

/** What to look at between frames too, under a theme. */
function _getCloseNames(themeName: string): InputName[] {
  return themeName === "classic" ? ["default", ...DENSEST] : DENSEST;
}

type Visit = {
  name: InputName;
  input: Input;
  themeName: string;
  visitIndex: number;
  start: number;
  end: number;
  where: string;
};

function _forEachVisit({
  getNames,
  check,
}: Readonly<{
  getNames: (themeName: string) => readonly InputName[];
  check: (visit: Readonly<Visit>) => void;
}>): void {
  TIMING_THEMES.forEach((themeName) => {
    getNames(themeName).forEach((name) => {
      const input: Input = COHORT_INPUTS[name];
      getWindowsFromInput(input).forEach(({ start, end }, visitIndex) => {
        const where = `${name} ${themeName} visit ${visitIndex}`;
        check({ name, input, themeName, visitIndex, start, end, where });
      });
    });
  });
}

function _getState({
  input: { visits, participants },
  personId,
  visitIndex,
}: Readonly<{ input: Input; personId: string; visitIndex: number }>) {
  return participants
    .find(({ id }) => {
      return id === personId;
    })
    ?.records.find(({ visitId }) => {
      return visitId === visits[visitIndex].id;
    })?.state;
}

test("the opening shows everyone at the baseline and no outcome", () => {
  TIMING_THEMES.forEach((themeName) => {
    NAMES.forEach((name) => {
      const input: Input = COHORT_INPUTS[name];
      const { people, cells, numFractions } = getLook({
        frame: 29,
        name,
        themeName,
      });
      assert.equal(people.length, input.participants.length, name);
      people.forEach(({ x }) => {
        assert.equal(x, BASELINE_X, name);
      });
      assert.deepEqual(cells, [], name);
      assert.equal(numFractions, 0, name);
      assert.equal(
        draw({ frame: 28, input, themeName }),
        draw({ frame: 29, input, themeName }),
        themeName,
      );
    });
  });
});

test("a column opens no cell early and stands still for its last two frames", () => {
  _forEachVisit({
    getNames: () => {
      return NAMES;
    },
    check: ({ name, input, themeName, visitIndex, start, end, where }) => {
      const look = (frame: number) => {
        return getLook({ frame, name, themeName });
      };
      const numPeople = input.participants.length;
      assert.equal(look(start).cells.length, numPeople * visitIndex, where);
      const settled = look(end - 1);
      assert.equal(settled.cells.length, numPeople * (visitIndex + 1), where);
      assert.deepEqual(settled.people, look(end).people, where);
    },
  });
});

test("an outcome shows when its person arrives, row after row", () => {
  _forEachVisit({
    getNames: _getCloseNames,
    check: ({ name, input, themeName, visitIndex, start, end, where }) => {
      const shown = new Map<string, number>();
      getQuarterFrames({ from: start, to: end }).forEach((frame) => {
        const { people, cells } = getLook({ frame, name, themeName });
        people.forEach(({ id, x }) => {
          const isMarked = cells.includes(
            `${id} ${input.visits[visitIndex].id}`,
          );
          if (isMarked && !shown.has(id)) {
            shown.set(id, frame);
          }
          const isExpected =
            _getState({ input, personId: id, visitIndex }) === "recorded";
          const isThere =
            Math.abs(x - getColumnCenter(visitIndex)) < CELL_REACH;
          assert.ok(
            !isMarked || !isExpected || isThere,
            `${where} f${frame} ${id}`,
          );
        });
      });
      const order = input.participants.map(({ id }) => {
        return shown.get(id) ?? Number.NaN;
      });
      order.slice(1).forEach((frame, index) => {
        assert.ok(frame >= order[index], `${where}: ${order.join(" ")}`);
      });
    },
  });
});

test("a fraction appears only after the last outcome of its column", () => {
  _forEachVisit({
    getNames: _getCloseNames,
    check: ({ name, input, themeName, visitIndex, start, end, where }) => {
      const looks = getQuarterFrames({ from: start, to: end }).map((frame) => {
        const { cells, numFractions } = getLook({ frame, name, themeName });
        return { frame, numCells: cells.length, numFractions };
      });
      const full = input.participants.length * (visitIndex + 1);
      const resolved = looks.find(({ numCells }) => {
        return numCells === full;
      });
      const published = looks.find(({ numFractions }) => {
        return numFractions === visitIndex + 1;
      });
      assert.ok(resolved && published, where);
      assert.ok(published.frame > resolved.frame, where);
      looks
        .filter(({ frame }) => {
          return frame < published.frame;
        })
        .forEach(({ numFractions }) => {
          assert.equal(numFractions, visitIndex, where);
        });
    },
  });
});

test("turning fractions off leaves none on any frame", () => {
  [29, 53, 81, 113, 150].forEach((frame) => {
    const look = getLook({ frame, name: "unknownWithoutFractions" });
    assert.equal(look.numFractions, 0, `f${frame}`);
  });
});

test("a person goes only to recorded visits, forward and in their own row", () => {
  TIMING_THEMES.forEach((themeName) => {
    (themeName === "classic" ? NAMES : DENSEST).forEach((name) => {
      const input: Input = COHORT_INPUTS[name];
      const windows = getWindowsFromInput(input);
      const looks = Array.from({ length: 90 }, (_unused, index) => {
        return getLook({ frame: 28 + index, name, themeName }).people;
      });
      input.participants.forEach(({ id }) => {
        const path = looks.map((people) => {
          const own = people.filter(propEq("id", id));
          assert.equal(own.length, 1, `${name} ${id}`);
          return own[0];
        });
        path.slice(1).forEach(({ x, y }, index) => {
          assert.ok(x >= path[index].x, `${name} ${themeName} ${id}`);
          assert.equal(y, path[0].y, `${name} ${id}`);
        });
        const stops = windows.map(({ end }) => {
          return path[end - 28].x;
        });
        stops.forEach((x, visitIndex) => {
          const isRecorded =
            _getState({ input, personId: id, visitIndex }) === "recorded";
          const before = stops[visitIndex - 1] ?? BASELINE_X;
          const center = getColumnCenter(visitIndex);
          assert.ok(
            isRecorded ? Math.abs(x - center) < CELL_REACH : x === before,
            `${name} ${themeName} ${id} visit ${visitIndex}: ${x}`,
          );
        });
      });
    });
  });
});

test("a return is bracketed with its missed cell for a moment, in that mode only", () => {
  const read = (options: Readonly<{ frame: number; input: Input }>) => {
    return [...draw(options).matchAll(/data-return-bracket="([^"]*)"/g)].map(
      ([, id]) => {
        return id;
      },
    );
  };
  const input = COHORT_INPUTS.default;
  assert.deepEqual(read({ frame: 81, input }), []);
  assert.deepEqual(read({ frame: 104, input }), ["c"]);
  assert.deepEqual(read({ frame: 114, input }), []);
  const plain: Input = { ...input, emphasis: "all-records" };
  assert.deepEqual(read({ frame: 104, input: plain }), []);
});

/** The missed cells a frame outlines, and how strongly. */
function _getOutlines(
  markup: string,
): Array<{ cell: string; opacity: number }> {
  return [
    ...markup.matchAll(
      /data-missed-outline="([^"]*)" data-outline-visit="([^"]*)" opacity="([^"]*)"/g,
    ),
  ].map(([, personId, visitId, opacity]) => {
    return { cell: `${personId} ${visitId}`, opacity: Number(opacity) };
  });
}

test("a missed cell is outlined with its mark, briefly and in that mode only", () => {
  TIMING_THEMES.forEach((themeName) => {
    const shippedInputs = _getCloseNames(themeName).map((name) => {
      return COHORT_INPUTS[name];
    });
    shippedInputs.forEach((shipped) => {
      const input: Input = { ...shipped, emphasis: "missed-and-returned" };
      const missed = input.participants.flatMap(({ id, records }) => {
        return records
          .filter(({ state }) => {
            return state === "missed";
          })
          .map(({ visitId }) => {
            return `${id} ${visitId}`;
          });
      });
      const seen = new Map<string, number[]>();
      Array.from({ length: 109 }, (_unused, index) => {
        return 29 + index;
      }).forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        _getOutlines(markup).forEach(({ cell, opacity }) => {
          const [personId, visitId] = cell.split(" ");
          assert.ok(
            markup.includes(
              `data-record-person="${personId}" data-record-visit="${visitId}" data-state="missed"`,
            ),
            `${themeName} f${frame} ${cell}`,
          );
          const known = seen.get(cell) ?? [];
          assert.ok(known.length > 0 || opacity === 1, `${themeName} ${cell}`);
          seen.set(cell, [...known, frame]);
        });
      });
      assert.deepEqual(new Set(seen.keys()), new Set(missed));
      seen.forEach((frames, cell) => {
        const length = frames.at(-1)! - frames[0];
        assert.ok(
          length >= 7 && length <= 16,
          `${themeName} ${cell} ${length}`,
        );
      });
    });
  });
  const { default: input } = COHORT_INPUTS;
  assert.deepEqual(_getOutlines(draw({ frame: 67.75, input })), []);
  assert.deepEqual(_getOutlines(draw({ frame: 68, input })), [
    { cell: "c v2", opacity: 1 },
  ]);
  assert.deepEqual(_getOutlines(draw({ frame: 79, input })), []);
  const plain: Input = { ...input, emphasis: "all-records" };
  assert.deepEqual(_getOutlines(draw({ frame: 70, input: plain })), []);
});

test("a newly due visit changes that person's cell, path and count alone", () => {
  const [before, after] = [COHORT_INPUTS.default, COHORT_INPUTS.newlyDue].map(
    (input) => {
      const markup = draw({ frame: 150, input });
      return {
        fractions: getFractionsFromMarkup(markup),
        others: getPeopleFromMarkup(markup).filter(({ id }) => {
          return id !== "e";
        }),
      };
    },
  );
  assert.deepEqual(before.fractions, ["6/6", "3/6", "2/6"]);
  assert.deepEqual(after.fractions, ["6/6", "3/6", "3/6"]);
  assert.deepEqual(after.others, before.others);
});

test("the finished record holds still in every theme", () => {
  TIMING_THEMES.forEach((themeName) => {
    Object.values(COHORT_INPUTS).forEach((input) => {
      const start = input.visits.length === 4 ? 137 : 114;
      const held = draw({ frame: start, input, themeName });
      assert.doesNotMatch(held, /NaN|Infinity/);
      [start + 0.5, 150, 167].forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), held, themeName);
      });
    });
  });
});

test("any order of seeks in one mounted tree draws what a fresh one does", async (context) => {
  const { draw: seek, drawFresh } = mountInDom(context);
  const frames = [150, 30, 45, 82, 60.5, 96, 20, 114, 53, 104];
  for (const input of [COHORT_INPUTS.default, COHORT_INPUTS.dense]) {
    for (const frame of frames) {
      const element = cohortStage.makeElement({ frame, input });
      assert.equal(await seek(element), await drawFresh(element), `f${frame}`);
    }
  }
});
