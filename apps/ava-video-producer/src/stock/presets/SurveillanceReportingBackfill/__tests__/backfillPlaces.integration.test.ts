import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { BACKFILL_INPUT_NAMES, BACKFILL_INPUTS } from "./backfillInputs";
import {
  backfillStage,
  BUILT_IN_THEMES,
  getChips,
  getColumns,
  getInkOf,
  getMiddle,
  getWords,
  readInk,
} from "./backfillStage";

const { draw, paintThemes } = backfillStage;

/** Themes that move or thicken lines, on top of the built-in ones. */
const LINE_THEMES = [
  ...BUILT_IN_THEMES,
  "heavy-lines",
  "rough-lines",
  "wildest-lines",
  "thickest-lines",
];

test("twelve reports of one day stand 18 apart and none covers another", () => {
  const input = BACKFILL_INPUTS.oneColumn;
  LINE_THEMES.forEach((themeName) => {
    const chips = getChips({
      markup: draw({ frame: 165, input, themeName }),
      input,
    });
    assert.equal(chips.length, 12);
    chips.slice(1).forEach((chip, index) => {
      const below = chips[index];
      const pitch = getMiddle(below).y - getMiddle(chip).y;
      assert.ok(Math.abs(pitch - 18) < 0.8, `${themeName} ${index} ${pitch}`);
      assert.ok(!isOverlapping(chip, below), `${themeName} ${index}`);
    });
    const numbers = chips.flatMap(({ numbers: own }) => {
      return own;
    });
    assert.deepEqual(
      numbers.map(Number),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    );
  });
});

test("the same rank has the same height on every day", () => {
  BACKFILL_INPUT_NAMES.forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    [39, 165].forEach((frame) => {
      const markup = draw({ frame, input });
      const settled = getChips({ markup, input }).filter(({ top }) => {
        return top > 230;
      });
      input.eventBins.forEach(({ id }) => {
        const heights = settled
          .filter((chip) => {
            const record = input.records.find(propEq("id", chip.id))!;
            return record.eventBinId === id;
          })
          .map((chip) => {
            return getMiddle(chip).y;
          })
          .sort((first, second) => {
            return second - first;
          });
        heights.forEach((height, rank) => {
          const where = `${name} f${frame} ${id} rank ${rank} ${height}`;
          assert.ok(Math.abs(height - (466 - 18 * rank)) < 1e-6, where);
        });
      });
    });
  });
});

test("each report lies whole in its own bar, and its bar on the axis", () => {
  BACKFILL_INPUT_NAMES.forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      const markup = draw({ frame: 165, input, themeName });
      const axis = getUnion(getInkOf({ markup, attribute: "data-day-line" }))!;
      const chips = getChips({ markup, input });
      input.eventBins.forEach(({ id }) => {
        const bar = getUnion(
          getInkOf({ markup, attribute: "data-bin-bar", value: id }),
        );
        chips.forEach((chip, index) => {
          if (input.records[index].eventBinId === id) {
            assert.ok(bar && isInside(chip, bar), `${name} ${chip.id}`);
            assert.ok(Math.abs(bar.bottom - axis.top) < 1e-6, name);
          }
        });
      });
    });
  });
});

test("reports that wait lie side by side under the revised snapshot", () => {
  const input = BACKFILL_INPUTS.oneColumn;
  ["classic", "heavy-lines", "wildest-lines"].forEach((themeName) => {
    const markup = draw({ frame: 0, input, themeName });
    const card = getUnion(
      getInkOf({ markup, attribute: "data-snapshot-card", value: "revised" }),
    )!;
    const waiting = getChips({ markup, input }).slice(1);
    waiting.forEach((chip, index) => {
      const where = `${themeName} ${chip.id}`;
      assert.ok(chip.left > card.left - 2 && chip.right < card.right, where);
      if (index > 0) {
        assert.ok(chip.left - waiting[index - 1].right > 6, where);
      }
    });
  });
});

test("the first reports of a day lie on the axis from the start", () => {
  BACKFILL_INPUT_NAMES.forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    const markup = draw({ frame: 0, input });
    const chips = getChips({ markup, input });
    input.eventBins.forEach(({ id }) => {
      const bar = getUnion(
        getInkOf({ markup, attribute: "data-bin-bar", value: id }),
      );
      chips.forEach((chip, index) => {
        const { eventBinId, firstSnapshot } = input.records[index];
        if (eventBinId === id && firstSnapshot === 0) {
          assert.ok(bar && isInside(chip, bar), `${name} ${chip.id}`);
        }
      });
    });
  });
});

test("each number stands centered and close over its own column at the end", () => {
  BACKFILL_INPUT_NAMES.forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      const markup = draw({ frame: 109, input, themeName });
      getColumns({ markup, input }).forEach(({ figures, middle, height }) => {
        const [figure] = figures;
        const gap = 475 - height - figure.bottom;
        assert.ok(gap >= 2 && gap <= 10, `${themeName} ${name} ${gap}`);
        const away = Math.abs(getMiddle(figure).x - middle);
        assert.ok(away < 2, `${themeName} ${name} ${away}`);
      });
    });
  });
});

test("each day's name is centered under its own column", () => {
  (["default", "takingTurns", "tallNeighbor"] as const).forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    BUILT_IN_THEMES.forEach((themeName) => {
      const markup = draw({ frame: 14, input, themeName });
      const columns = getColumns({ markup, input });
      input.eventBins.forEach(({ label }, index) => {
        const [word, ...others] = getWords({ markup, label });
        assert.ok(word && others.length === 0, `${themeName} ${label}`);
        const away = Math.abs(getMiddle(word).x - columns[index].middle);
        assert.ok(away < 4, `${themeName} ${name} ${label} ${away}`);
        assert.ok(word.top > 475 && word.top < 500, `${themeName} ${label}`);
      });
    });
  });
});

test("the unit heads the numbers at the start of the axis", () => {
  (["default", "changed", "takingTurns", "oneColumn"] as const).forEach(
    (name) => {
      const input = BACKFILL_INPUTS[name];
      const markup = draw({ frame: 39, input });
      const [unit] = getWords({ markup, label: input.copy.unit });
      const axis = getUnion(
        getInkOf({ markup, attribute: "data-chart-axis" }),
      )!;
      assert.ok(Math.abs(unit.left - axis.left) < 4, name);
      assert.ok(axis.top - unit.bottom < 8 && axis.top > unit.bottom, name);
      // It belongs to the first number, however high the other columns are.
      const held = draw({ frame: 150, input });
      const [{ figures }] = getColumns({ markup: held, input });
      const [{ bottom }] = getWords({ markup: held, label: input.copy.unit });
      const gap = figures[0].top - bottom;
      assert.ok(gap > 0 && gap < 12, `${name} ${gap}`);
    },
  );
});

test("everything stays on the stage in the heaviest and wildest lines", () => {
  ["wildest-lines", "thickest-lines"].forEach((themeName) => {
    BACKFILL_INPUT_NAMES.forEach((name) => {
      [14, 50, 70, 98, 150].forEach((frame) => {
        const input = BACKFILL_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        readInk(markup).forEach((ink) => {
          const where = `${themeName} ${name} f${frame} ${JSON.stringify(ink)}`;
          assert.ok(ink.left >= 0 && ink.right <= 960, where);
          assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
        });
      });
    });
  });
});

test("cards, tray, chart and list keep clear of each other in every theme", () => {
  (["dense", "oneColumn", "widest"] as const).forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const markup = draw({ frame: 60, input, themeName });
      const parts = [
        ...["earlier", "revised"].map((value) => {
          return getInkOf({ markup, attribute: "data-snapshot-card", value });
        }),
        getInkOf({ markup, attribute: "data-record-row" }),
        getInkOf({ markup, attribute: "data-chart-axis" }),
        getInkOf({ markup, attribute: "data-record-token" }).filter(
          ({ bottom }) => {
            return bottom < 230;
          },
        ),
      ].map(getUnion);
      parts.forEach((part, index) => {
        parts.slice(index + 1).forEach((other, offset) => {
          assert.ok(part && other, `${themeName} ${name} ${index}`);
          assert.ok(
            !isOverlapping(part, other),
            `${themeName} ${name} ${index} ${index + 1 + offset}`,
          );
        });
      });
    });
  });
});
