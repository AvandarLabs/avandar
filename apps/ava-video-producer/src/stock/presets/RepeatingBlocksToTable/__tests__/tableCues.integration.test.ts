import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  getBoxesByMark,
  getCellTexts,
  getDashedMarks,
  getGroupMarkup,
  getOpacity,
} from "./readTable";
import {
  FEW_THEMES,
  getExpectedCells,
  getTurns,
  TABLE_INPUTS,
  tableStage,
  TRAVELING_INPUTS,
} from "./tableStage";
import type { Input } from "../RepeatingBlocksToTable.schema";

const { draw, makeElement, timingThemes } = tableStage;
test("the sections are complete at f12 and unchanged until f165", () => {
  timingThemes.forEach((themeName) => {
    (["default", "threeByThree", "dense"] as const).forEach((name) => {
      const input = TABLE_INPUTS[name];
      const getSections = (frame: number) => {
        const markup = draw({ input, frame, themeName });
        return getGroupMarkup({ markup, mark: "data-source-sections" });
      };
      const first = getSections(12);
      const where = `${themeName} ${name}`;
      assert.ok(first, where);
      [31, 40, 56, 61, 66, 77, 78, 90, 99, 110, 129, 165].forEach((frame) => {
        assert.equal(getSections(frame), first, `${where} f${frame}`);
      });
    });
    const markup = draw({
      input: TABLE_INPUTS.default,
      frame: 12,
      themeName,
    });
    ["Original", "Site West", "Action:", "Repair tap", "Not stated"].forEach(
      (label) => {
        const opacity = getOpacity({ markup, label });
        assert.ok(opacity !== undefined && opacity >= 0.9, `${label} f12`);
      },
    );
  });
});

test("the empty table comes at f32 and can be read at f55", () => {
  timingThemes.forEach((themeName) => {
    const input = TABLE_INPUTS.default;
    const getTable = (frame: number) => {
      const markup = draw({ input, frame, themeName });
      return getGroupMarkup({ markup, mark: "data-result-table" });
    };
    assert.equal(getTable(31.75), undefined, `${themeName} is early`);
    const start = draw({ input, frame: 32, themeName });
    assert.ok(getOpacity({ markup: start, label: "Action" })! > 0, themeName);
    const table = getTable(55)!;
    ["Extracted result", "Action", "Need", "Site West", "Site East"].forEach(
      (label) => {
        const opacity = getOpacity({ markup: table, label });
        assert.ok(opacity !== undefined && opacity >= 0.9, `${label} f55`);
      },
    );
    const markup = draw({ input, frame: 55, themeName });
    assert.deepEqual(
      getCellTexts(markup),
      getExpectedCells({ input, numDone: 0 }),
    );
  });
});

test("each section fills its own row in its turn and no other", () => {
  FEW_THEMES.forEach((themeName) => {
    TRAVELING_INPUTS.forEach((name) => {
      const input: Input = TABLE_INPUTS[name];
      getTurns(input).forEach(({ from, last }, index) => {
        [from - 0.25, last - 0.25].forEach((frame) => {
          assert.deepEqual(
            getCellTexts(draw({ input, frame, themeName })),
            getExpectedCells({ input, numDone: index }),
            `${themeName} ${name} f${frame}`,
          );
        });
        assert.deepEqual(
          getCellTexts(draw({ input, frame: last, themeName })),
          getExpectedCells({ input, numDone: index + 1 }),
          `${themeName} ${name} f${last}`,
        );
      });
    });
  });
});

test("values can be read in full on the frame they arrive", () => {
  timingThemes.forEach((themeName) => {
    const input = TABLE_INPUTS.default;
    [
      { frame: 77, labels: ["Repair tap", "Spare seal"] },
      { frame: 99, labels: ["Check pump", "Not stated"] },
    ].forEach(({ frame, labels }) => {
      const markup = draw({ input, frame, themeName });
      const table = getGroupMarkup({ markup, mark: "data-result-table" })!;
      labels.forEach((label) => {
        const opacity = getOpacity({ markup: table, label });
        assert.ok(
          opacity !== undefined && opacity >= 0.9,
          `${label} f${frame}`,
        );
      });
    });
  });
});

test("the missing word is dashed in its line, on its way and in its cell", () => {
  const cases = [
    { name: "default", key: "two:need", turn: 1 },
    { name: "shiftedMissing", key: "one:action", turn: 0 },
    { name: "cellsReversed", key: "two:need", turn: 1 },
  ] as const;
  FEW_THEMES.forEach((themeName) => {
    cases.forEach(({ name, key, turn }) => {
      const input: Input = TABLE_INPUTS[name];
      const { from, last } = getTurns(input)[turn];
      const getDashed = (frame: number) => {
        const markup = draw({ input, frame, themeName });
        return ["data-source-value", "data-traveler", "data-cell-box"].map(
          (mark) => {
            return getDashedMarks({ markup, mark });
          },
        );
      };
      const where = `${themeName} ${name}`;
      assert.deepEqual(getDashed(12), [[key], [], []], where);
      assert.deepEqual(getDashed(from - 0.25), [[key], [], []], where);
      assert.deepEqual(getDashed(from + 8), [[key], [key], []], where);
      [last, 129, 165].forEach((frame) => {
        assert.deepEqual(getDashed(frame), [[key], [], [key]], where);
      });
    });
  });
});

test("the order of a section's cells changes nothing on any frame", () => {
  Array.from({ length: 60 }, (_, step) => {
    return step * 3;
  }).forEach((frame) => {
    assert.equal(
      draw({ input: TABLE_INPUTS.cellsReversed, frame }),
      draw({ input: TABLE_INPUTS.default, frame }),
      `f${frame}`,
    );
  });
});

test("shared columns are checked at f100 and rows at f114, once", () => {
  timingThemes.forEach((themeName) => {
    (["default", "threeByThree", "dense"] as const).forEach((name) => {
      const input: Input = TABLE_INPUTS[name];
      const getMarks = ({
        frame,
        mark,
      }: Readonly<{ frame: number; mark: string }>) => {
        const markup = draw({ input, frame, themeName });
        return getBoxesByMark({ markup, mark });
      };
      const where = `${themeName} ${name}`;
      [
        { mark: "data-column-check", cue: 100, items: input.fields },
        { mark: "data-row-check", cue: 114, items: input.blocks },
      ].forEach(({ mark, cue, items }) => {
        assert.equal(
          getMarks({ frame: cue - 0.25, mark }).size,
          0,
          `${where} ${mark}`,
        );
        [cue, 128, 167].forEach((frame) => {
          assert.deepEqual(
            [...getMarks({ frame, mark }).keys()],
            /* oxlint-disable-next-line avandar/property-helper-callbacks --
               `prop` cannot type a union of array types. */
            items.map(({ id }) => {
              return id;
            }),
            `${where} ${mark} f${frame}`,
          );
        });
      });
      const cells = getMarks({ frame: 128, mark: "data-output-cell" });
      const lastRow = cells.get(
        `${input.blocks.at(-1)!.id}:${input.fields[0].id}`,
      )!;
      getMarks({ frame: 128, mark: "data-column-check" }).forEach((box) => {
        assert.ok(box.bottom >= lastRow.bottom - 3, `${where} columns end`);
      });
      getMarks({ frame: 128, mark: "data-row-check" }).forEach((box) => {
        assert.ok(box.right >= 905, `${where} rows end`);
      });
    });
  });
});

test("everything rests from f128 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    (["default", "threeByThree", "dense"] as const).forEach((name) => {
      const input = TABLE_INPUTS[name];
      assert.equal(
        draw({ input, frame: 128, themeName }),
        draw({ input, frame: 167, themeName }),
        `${themeName} ${name}`,
      );
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 42, 77, 66, 12, 86, 101, 125, 179, 0, 55, 112];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: TABLE_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
