import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  isInside,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getBoxesByMark,
  getWordsInBox,
} from "../../RepeatingBlocksToTable/__tests__/readTable";
import {
  BUILT_IN_THEMES,
  getAllInputs,
  getExpectedCells,
  OBSERVATION_INPUTS,
  observationStage,
  TURNS,
} from "./observationStage";
import { getGroup, listPlacedWords } from "./readObservations";
import type { Input } from "../WideTableToObservations.schema";

const { draw, paintThemes } = observationStage;
/** Lines are painted around the edge they belong to, half on either side. */
const HEAVIEST_LINE = 5;

/** The boxes of a mark from the top down. */
function _getBoxes(options: Readonly<{ markup: string; mark: string }>): Box[] {
  return [...getBoxesByMark(options).values()];
}

test("all lines and cards stay on the stage in any theme", () => {
  paintThemes.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      [56, 97, 150].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        getPaintedInkFromMarkup(markup).forEach((ink) => {
          const where = `${name} ${themeName} f${frame}`;
          assert.ok(ink.left >= 0 && ink.right <= 960, where);
          assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
        });
      });
    });
  });
});

test("rows follow the heads and each other without a gap, left out or not", () => {
  paintThemes.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const markup = draw({ input, frame: 150, themeName });
      const where = `${themeName} ${name}`;
      const rows = _getBoxes({ markup, mark: "data-observation" });
      const heads = _getBoxes({ markup, mark: "data-result-head" });
      const numKept = getExpectedCells(input).filter(({ isOmitted }) => {
        return !isOmitted;
      }).length;
      assert.equal(rows.length, numKept, where);
      const headBottom = Math.max(...heads.map(prop("bottom")));
      const edges = [headBottom, ...rows.map(prop("bottom"))];
      rows.forEach(({ top }, index) => {
        const distance = top - edges[index];
        assert.ok(Math.abs(distance) <= HEAVIEST_LINE + 3, `${where} ${index}`);
      });
      const heights = rows.map(({ top, bottom }) => {
        return Math.round(bottom - top);
      });
      assert.ok(new Set(heights).size <= 1, `${where} ${heights}`);
    });
  });
});

test("the count stands right under the last row, or under the empty result", () => {
  paintThemes.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const markup = draw({ input, frame: 111, themeName });
      const where = `${themeName} ${name}`;
      const [line] = getWordsFromMarkup(
        getGroup({ markup, mark: "data-missing-count" }),
      );
      const rows = _getBoxes({ markup, mark: "data-observation" });
      const empty = _getBoxes({ markup, mark: "data-empty-result" });
      const above = [...rows, ...empty].map(prop("bottom"));
      assert.equal(empty.length, rows.length === 0 ? 1 : 0, where);
      const distance = line.top - Math.max(...above);
      assert.ok(distance >= 2 && distance <= 32, `${where} ${distance}`);
      assert.ok(line.bottom <= 575, where);
    });
  });
});

test("nothing travels and nothing is stretched: a row is whole in its place", () => {
  ["classic", "slowest-everything"].forEach((themeName) => {
    (["default", "omitGuidesOn", "dense"] as const).forEach((name) => {
      const input: Input = OBSERVATION_INPUTS[name];
      const marks = ["data-source-cell", "data-observation"];
      const settled = draw({ input, frame: 150, themeName });
      const places = marks.map((mark) => {
        return getBoxesByMark({ markup: settled, mark });
      });
      const words = new Set(listPlacedWords(settled).map(prop("place")));
      Array.from({ length: 99 }, (_, step) => {
        return 12 + step;
      }).forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const where = `${themeName} ${name} f${frame}`;
        marks.forEach((mark, index) => {
          getBoxesByMark({ markup, mark }).forEach((box, key) => {
            assert.deepEqual(box, places[index].get(key), `${where} ${key}`);
          });
        });
        listPlacedWords(markup).forEach(({ place }) => {
          assert.ok(words.has(place), `${where} ${place}`);
        });
      });
    });
  });
});

test("the table stays clear of the result under it in any theme", () => {
  paintThemes.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const markup = draw({ input, frame: 150, themeName });
      const cells = _getBoxes({ markup, mark: "data-source-cell" });
      const result = getWordsFromMarkup(
        getGroup({ markup, mark: "data-result" }),
      );
      const lowest = Math.max(...cells.map(prop("bottom")));
      const highest = Math.min(...result.map(prop("top")));
      assert.ok(highest > lowest, `${themeName} ${name}`);
    });
  });
});

test("each head stands over the column that shares it", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const markup = draw({ input, frame: 150, themeName });
      const where = `${themeName} ${name}`;
      const cells = getExpectedCells(input);
      const heads = getWordsFromMarkup(
        getGroup({ markup, mark: "data-result-heads" }),
      );
      const measures = getBoxesByMark({ markup, mark: "data-measure-head" });
      cells.forEach(({ key }) => {
        const row = getWordsFromMarkup(
          getGroup({ markup, mark: "data-row", value: key }),
        );
        row.slice(0, 4).forEach(({ left, label }, index) => {
          // A dashed box sets its word in a little.
          const distance = left - heads[index].left;
          assert.ok(distance >= -2 && distance <= 10, `${where} ${label}`);
        });
        const [, measureIndex] = key.split(":");
        const head = measures.get(measureIndex)!;
        const cell = getBoxesByMark({ markup, mark: "data-source-cell" }).get(
          key,
        )!;
        assert.ok(Math.abs(cell.left - head.left) < 1e-6, where);
        assert.ok(Math.abs(cell.right - head.right) < 1e-6, where);
      });
    });
  });
});

test("a cell holds its value and its small number, clear of its edges", () => {
  paintThemes.forEach((themeName) => {
    getAllInputs().forEach(({ name, input }) => {
      const markup = draw({ input, frame: 97, themeName });
      const cells = getBoxesByMark({ markup, mark: "data-source-cell" });
      getExpectedCells(input).forEach(({ key, value, place }) => {
        const where = `${themeName} ${name} ${key}`;
        const box = cells.get(key)!;
        const words = getWordsInBox({ markup, box });
        const texts = input.showSourceGuides ? [value, place] : [value];
        assert.deepEqual(words.map(prop("label")).sort(), texts.sort(), where);
        const free = {
          left: box.left + 4,
          right: box.right - 4,
          top: box.top + 2,
          bottom: box.bottom - 2,
        };
        words.forEach((word) => {
          assert.ok(isInside(word, free), `${where} ${word.label}`);
        });
        const [figure, number] = [value, place].map((label) => {
          return words.find(propEq("label", label));
        });
        // The longest figure never comes close to the number in its corner.
        assert.ok(!number || number.left - figure!.right >= 8, where);
      });
    });
  });
});

test("words stay in one piece on one line in the built-in themes", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    getAllInputs()
      .filter(({ name }) => {
        return name !== "longNumbers";
      })
      .forEach(({ name, input }) => {
        TURNS.forEach(({ last }) => {
          const markup = draw({ input, frame: last, themeName });
          const words = getWordsFromMarkup(markup);
          assert.ok(words.length > 0, name);
          words.forEach(({ top, bottom, label }) => {
            const where = `${themeName} ${name} ${label}`;
            assert.ok(bottom - top < 28, `${where} takes several lines`);
          });
        });
      });
  });
});

test("short words are set at the theme's size and the widest ones shrink", () => {
  const getSize = ({
    input,
    themeName,
  }: Readonly<{ input: Input; themeName: string }>): number => {
    const markup = draw({ input, frame: 150, themeName });
    const [{ label }] = input.subjects;
    const drawn = getDrawnStockPaintFromMarkup(markup).texts.filter(
      propEq("label", label),
    );
    // Once beside its values, and once in each row about it.
    assert.ok(drawn.length >= 2, `${themeName} ${label}`);
    return Math.min(...drawn.map(prop("fontSize")));
  };
  BUILT_IN_THEMES.forEach((themeName) => {
    const { default: usual, longWords, dense } = OBSERVATION_INPUTS;
    assert.equal(getSize({ input: usual, themeName }), 20, themeName);
    assert.ok(getSize({ input: longWords, themeName }) >= 18, themeName);
    assert.ok(getSize({ input: dense, themeName }) >= 14, themeName);
  });
});
