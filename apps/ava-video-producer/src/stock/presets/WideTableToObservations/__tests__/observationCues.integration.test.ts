import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getMarkValues } from "../../RepeatingBlocksToTable/__tests__/readTable";
import {
  BUILT_IN_THEMES,
  FEW_THEMES,
  getAllInputs,
  getExpectedCells,
  OBSERVATION_INPUTS,
  observationStage,
  TURNS,
  type ExpectedCell,
} from "./observationStage";
import {
  getGroup,
  getLabels,
  getOpacityOfMark,
  getRowKeys,
  listPlacedWords,
  listUnreadable,
} from "./readObservations";
import type { Input } from "../WideTableToObservations.schema";

const { draw, makeElement, timingThemes } = observationStage;
const HEADS = ["Subject", "Measure", "Value", "Unit"];

/** The four texts of a row, and its place number when guides are shown. */
function _getRowLabels({
  cell,
  input,
}: Readonly<{ cell: ExpectedCell; input: Input }>): string[] {
  const { subject, measure, value, unit, place } = cell;
  const labels = [subject, measure, value, unit];
  return input.showSourceGuides ? [...labels, place] : labels;
}

test("the wide table is complete at f12 and keeps every word to the end", () => {
  timingThemes.forEach((themeName) => {
    (["default", "omitGuidesOn", "dense"] as const).forEach((name) => {
      const input: Input = OBSERVATION_INPUTS[name];
      const where = `${themeName} ${name}`;
      const getWords = (frame: number): string => {
        const markup = draw({ input, frame, themeName });
        const words = getGroup({ markup, mark: "data-source-words" });
        assert.deepEqual(listUnreadable(markup), [], `${where} f${frame}`);
        return words;
      };
      const first = getWords(12);
      const expected = [
        input.copy.source,
        ...input.measures.flatMap(({ label, unit }) => {
          return [label, unit];
        }),
        ...input.subjects.map(prop("label")),
        ...getExpectedCells(input).flatMap(({ value, place }) => {
          return [value, place];
        }),
      ];
      assert.deepEqual(getLabels(first).sort(), expected.sort(), where);
      // Frames on which everything that has come can be read in full.
      [31, 56, 69, 83, 96, 110, 111, 129, 150].forEach((frame) => {
        assert.equal(getWords(frame), first, `${where} f${frame}`);
      });
    });
  });
});

test("four heads stand over an empty result before the first row", () => {
  timingThemes.forEach((themeName) => {
    const input = OBSERVATION_INPUTS.default;
    const getResult = (frame: number): string => {
      const markup = draw({ input, frame, themeName });
      return getGroup({ markup, mark: "data-result" });
    };
    assert.equal(getResult(31.75), "", `${themeName} is early`);
    assert.notEqual(getResult(32), "", `${themeName} is late`);
    const markup = draw({ input, frame: 32, themeName });
    HEADS.forEach((head) => {
      const mark = `data-result-head="${head.toLowerCase()}"`;
      assert.ok(getOpacityOfMark({ markup, mark }) > 0, `${themeName} ${head}`);
    });
    const result = getResult(56);
    const expected = [input.copy.result, ...HEADS];
    assert.deepEqual(getLabels(result), expected, themeName);
    assert.deepEqual(listUnreadable(result), [], themeName);
    assert.match(result, /data-empty-result/, themeName);
    [56, 56.75].forEach((frame) => {
      assert.doesNotMatch(getResult(frame), /data-observation=/, themeName);
    });
  });
});

test("the first cell is marked from f44 on, before its row comes", () => {
  timingThemes.forEach((themeName) => {
    const input = OBSERVATION_INPUTS.default;
    const early = draw({ input, frame: 43.75, themeName });
    const start = draw({ input, frame: 44, themeName });
    assert.deepEqual(
      getMarkValues({ markup: early, mark: "data-pair-mark" }),
      [],
      themeName,
    );
    assert.ok(
      getOpacityOfMark({ markup: start, mark: "data-pair-mark" }) > 0,
      `${themeName} is late`,
    );
    const markup = draw({ input, frame: 56, themeName });
    ["data-pair-mark", "data-name-mark", "data-head-mark"].forEach((mark) => {
      const where = `${themeName} ${mark}`;
      assert.equal(getMarkValues({ markup, mark }).length, 1, where);
      assert.ok(getOpacityOfMark({ markup, mark }) >= 0.9, where);
    });
    assert.deepEqual(getMarkValues({ markup, mark: "data-pair-mark" }), [
      "0:0",
    ]);
  });
});

test("each cell has its turn: it and its row answer on the same frame", () => {
  FEW_THEMES.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const cells = getExpectedCells(input);
      TURNS.forEach(({ from, last }, index) => {
        const where = `${themeName} ${name} turn ${index}`;
        const { key, isOmitted } = cells[index];
        const getKept = (numDone: number): string[] => {
          return cells
            .slice(0, numDone)
            .filter((cell) => {
              return !cell.isOmitted;
            })
            .map(prop("key"));
        };
        const before = draw({ input, frame: from - 0.25, themeName });
        assert.deepEqual(getRowKeys(before), getKept(index), where);
        const start = draw({ input, frame: from, themeName });
        assert.deepEqual(getRowKeys(start), getKept(index + 1), where);
        const answers = [
          ...(isOmitted ? ["data-left-out"] : ["data-row"]),
          ...(input.showSourceGuides ? ["data-pair-mark"] : []),
        ];
        answers.forEach((mark) => {
          const own = `${mark}="${key}"`;
          const isWaiting = mark === "data-pair-mark" && index === 0;
          assert.equal(before.includes(own), isWaiting, `${where} ${mark}`);
          assert.ok(
            getOpacityOfMark({ markup: start, mark: own }) > 0,
            `${where} ${mark}`,
          );
        });
        const done = draw({ input, frame: last, themeName });
        const row = getGroup({ markup: done, mark: "data-row", value: key });
        assert.deepEqual(
          getLabels(row),
          isOmitted ? [] : _getRowLabels({ cell: cells[index], input }),
          where,
        );
        assert.deepEqual(listUnreadable(done), [], `${where} f${last}`);
      });
    });
  });
});

test("only the cell in its turn and its own row are marked", () => {
  ["classic", "slowest-everything", "fast-tempo"].forEach((themeName) => {
    (["default", "omitGuidesOn", "firstMissingOmitted"] as const).forEach(
      (name) => {
        const input: Input = OBSERVATION_INPUTS[name];
        const cells = getExpectedCells(input);
        getQuarterFrames({ from: 57, to: 112 }).forEach((frame) => {
          const markup = draw({ input, frame, themeName });
          const where = `${themeName} ${name} f${frame}`;
          const turn = TURNS.findIndex(({ from, last }) => {
            return frame >= from && frame < last + 1;
          });
          const cell = turn < 0 ? undefined : cells[turn];
          assert.deepEqual(
            getMarkValues({ markup, mark: "data-pair-mark" }),
            cell ? [cell.key] : [],
            where,
          );
          assert.deepEqual(
            getMarkValues({ markup, mark: "data-row-mark" }),
            cell && !cell.isOmitted ? [cell.key] : [],
            where,
          );
          assert.deepEqual(
            [
              ...getMarkValues({ markup, mark: "data-name-mark" }),
              ...getMarkValues({ markup, mark: "data-head-mark" }),
            ],
            cell ? cell.key.split(":") : [],
            where,
          );
        });
      },
    );
  });
});

test("guides off takes away the marks and the corner numbers, and no more", () => {
  const marks = /data-(pair|row|name|head)-mark|data-(row-)?place/;
  BUILT_IN_THEMES.forEach((themeName) => {
    (["default", "omitGuidesOn", "unitsAndZero"] as const).forEach((name) => {
      const shown: Input = OBSERVATION_INPUTS[name];
      const hidden = { ...shown, showSourceGuides: false };
      const places = getExpectedCells(shown).map(prop("place"));
      [12, 56, 57, 69, 83, 96, 110, 111, 150].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        const read = (input: Input): string[] => {
          const markup = draw({ input, frame, themeName });
          return listPlacedWords(markup)
            .filter(({ label }) => {
              return !places.includes(label);
            })
            .map(prop("place"));
        };
        assert.deepEqual(read(hidden), read(shown), where);
        const markup = draw({ input: hidden, frame, themeName });
        assert.doesNotMatch(markup, marks, where);
        assert.match(draw({ input: shown, frame, themeName }), marks, where);
        assert.deepEqual(
          getRowKeys(markup),
          getRowKeys(draw({ input: shown, frame, themeName })),
          where,
        );
      });
    });
  });
});

test("the order of a subject's values changes nothing on any frame", () => {
  const input = OBSERVATION_INPUTS.omitGuidesOn;
  const reversed = {
    ...input,
    subjects: input.subjects.map((subject) => {
      return { ...subject, values: [...subject.values].reverse() };
    }),
  };
  Array.from({ length: 60 }, (_, step) => {
    return step * 3;
  }).forEach((frame) => {
    assert.equal(
      draw({ input: reversed, frame }),
      draw({ input, frame }),
      `f${frame}`,
    );
  });
});

test("nothing changes from the count of missing cells to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    (["default", "omitGuidesOn", "changed"] as const).forEach((name) => {
      const input: Input = OBSERVATION_INPUTS[name];
      const settled = draw({ input, frame: 111, themeName });
      [112, 120, 129.5, 150, 167].forEach((frame) => {
        assert.equal(
          draw({ input, frame, themeName }),
          settled,
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 42, 77, 66, 12, 86, 101, 125, 179, 0, 55, 111];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const input: Input = OBSERVATION_INPUTS.omitGuidesOn;
    const element = makeElement({ frame, input });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
