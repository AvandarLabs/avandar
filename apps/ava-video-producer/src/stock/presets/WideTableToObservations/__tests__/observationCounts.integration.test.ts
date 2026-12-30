import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  getDashedMarks,
  getMarkValues,
} from "../../RepeatingBlocksToTable/__tests__/readTable";
import {
  FEW_THEMES,
  getAllInputs,
  getExpectedCells,
  getExpectedCountLine,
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
  getTally,
} from "./readObservations";
import type { Input } from "../WideTableToObservations.schema";

const { draw, timingThemes } = observationStage;

test("rows and left out cells add up to four from f110 to the end", () => {
  timingThemes.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const cells = getExpectedCells(input);
      [110, 129, 150].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const where = `${themeName} ${name} f${frame}`;
        const leftOut = getMarkValues({ markup, mark: "data-left-out" });
        assert.equal(getRowKeys(markup).length + leftOut.length, 4, where);
        assert.deepEqual(
          leftOut,
          cells
            .filter(({ isOmitted }) => {
              return isOmitted;
            })
            .map(prop("key")),
          where,
        );
        [
          ...getRowKeys(markup).map((key) => {
            return `data-row="${key}"`;
          }),
          ...leftOut.map((key) => {
            return `data-left-out="${key}"`;
          }),
        ].forEach((mark) => {
          assert.ok(getOpacityOfMark({ markup, mark }) >= 0.9, where);
        });
      });
    });
  });
});

test("the counter goes up in the turn of a missing cell and at no other", () => {
  FEW_THEMES.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const cells = getExpectedCells(input);
      TURNS.forEach(({ from }, index) => {
        [from - 0.25, from].forEach((frame, numNow) => {
          const done = cells.slice(0, index + numNow);
          const omitted = done.filter(({ isOmitted }) => {
            return isOmitted;
          }).length;
          const missing = done.filter(({ isMissing }) => {
            return isMissing;
          }).length;
          assert.deepEqual(
            getTally(draw({ input, frame, themeName })),
            { kept: missing - omitted, omitted },
            `${themeName} ${name} f${frame}`,
          );
        });
      });
    });
  });
});

test("the count of missing cells is whole at f111 and not there before", () => {
  timingThemes.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const getCount = (frame: number): string => {
        const markup = draw({ input, frame, themeName });
        return getGroup({ markup, mark: "data-missing-count" });
      };
      const where = `${themeName} ${name}`;
      assert.equal(getCount(110.75), "", where);
      [111, 129, 150].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        assert.deepEqual(
          getLabels(getCount(frame)),
          [getExpectedCountLine(input)],
          `${where} f${frame}`,
        );
        const mark = "data-missing-count";
        assert.equal(getOpacityOfMark({ markup, mark }), 1, where);
      });
    });
  });
});

test("a missing cell is dashed in the table and in the row it keeps", () => {
  FEW_THEMES.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const cells = getExpectedCells(input);
      const getKeys = (check: (cell: ExpectedCell) => boolean): string[] => {
        return cells.filter(check).map(prop("key"));
      };
      [12, 56, 150].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(
          getDashedMarks({ markup, mark: "data-missing-cell" }),
          getKeys(prop("isMissing")),
          where,
        );
        const kept = getKeys(({ isMissing, isOmitted }) => {
          return isMissing && !isOmitted;
        });
        assert.deepEqual(
          getDashedMarks({ markup, mark: "data-missing-value" }),
          frame < 57 ? [] : kept,
          where,
        );
      });
    });
  });
});

test("a true zero is a value like any other", () => {
  const input: Input = OBSERVATION_INPUTS.unitsAndZeroOmitted;
  const markup = draw({ input, frame: 150 });
  const row = getGroup({ markup, mark: "data-row", value: "0:0" });
  assert.deepEqual(getLabels(row), [
    "Site A",
    "Doses given",
    "0",
    "doses",
    "1/1",
  ]);
  assert.doesNotMatch(row, /stroke-dasharray/);
  assert.deepEqual(getRowKeys(markup), ["0:0", "1:1"]);
  assert.deepEqual(getTally(markup), { kept: 0, omitted: 2 });
});
