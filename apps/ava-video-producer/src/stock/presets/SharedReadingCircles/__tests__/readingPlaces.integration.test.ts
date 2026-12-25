import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawReading,
  getMarkedBox,
  getMarkedInk,
  getPaintThemesForInput,
  getPlace,
  getTableX,
  READING_INPUT_NAMES,
  READING_INPUTS,
  readingStage,
} from "./readingStage";
import type {
  Box,
  Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../SharedReadingCircles.schema";

const { getTheme, paintThemes } = readingStage;
const {
  default: usual,
  changed,
  frontFour,
  sideFour,
  sideThree,
} = READING_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

test("everything painted is on the stage", () => {
  READING_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      [14, 42, 69, 119, 150].forEach((frame) => {
        const input = READING_INPUTS[name];
        const markup = drawReading({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("every reader has two arms on every frame", () => {
  [usual, frontFour, sideFour].forEach((input) => {
    getQuarterFrames({ from: 12, to: 150 }).forEach((frame) => {
      const people = getPeopleFromMarkup(drawReading({ frame, input }));
      const where = `${input.startingShelf} f${frame}`;
      assert.equal(people.length, input.learners.length, where);
      people.forEach((person) => {
        const { clear, apart } = getArmCounts(person);
        assert.deepEqual({ clear, apart }, { clear: 2, apart: 2 }, where);
      });
    });
  });
});

/** The parts of each reader and book on a frame, by their IDs. */
function _readMovingParts(
  shot: Readonly<{ frame: number; input: Input; themeName: string }>,
): { figures: Ink[][]; covers: Ink[][] } {
  const ink = getPaintedInkFromMarkup(drawReading(shot));
  const { learners, books } = shot.input;
  const listParts = ({
    mark,
    id,
  }: Readonly<{ mark: string; id: string }>): Ink[] => {
    return ink.filter(({ data }) => {
      return data[mark] === id;
    });
  };
  return {
    figures: learners.map(({ id }) => {
      return listParts({ mark: "data-reader-figure", id });
    }),
    covers: books.map(({ id }) => {
      return listParts({ mark: "data-book-cover", id });
    }),
  };
}

function _isTouching({
  parts,
  others,
}: Readonly<{ parts: readonly Ink[]; others: readonly Ink[] }>): boolean {
  return parts.some((part) => {
    return others.some((other) => {
      return isOverlapping(part, other);
    });
  });
}

/** Whether the box around a figure reaches into a round table. */
function _isInTable({
  box: { left, right, top, bottom },
  tableX,
}: Readonly<{ box: Box; tableX: number }>): boolean {
  return [left, right].some((x) => {
    return [top, bottom].some((y) => {
      return ((x - tableX) / 94) ** 2 + ((y - 318) / 48) ** 2 < 0.9;
    });
  });
}

test("nobody walks through a table, another reader or a book", () => {
  ["classic", "thickest-lines"].forEach((themeName) => {
    [usual, frontFour, sideFour, sideThree, changed].forEach((input) => {
      const opening = drawReading({ frame: 14, input });
      const tableXs = input.readingGroups.map(({ bookId }) => {
        return getTableX({ markup: opening, bookId });
      });
      getQuarterFrames({ from: 20, to: 118 }).forEach((frame) => {
        const where = `${themeName} ${input.startingShelf} f${frame}`;
        const { covers, figures } = _readMovingParts({
          ...{ frame, input, themeName },
        });
        figures.forEach((figure, index) => {
          const box = getUnion(figure)!;
          tableXs.forEach((tableX) => {
            assert.ok(
              !_isInTable({ box, tableX }),
              `${where} ${index} in table`,
            );
          });
          [...figures.slice(index + 1), ...covers].forEach((other) => {
            assert.ok(
              !_isTouching({ parts: figure, others: other }),
              `${where} ${index}`,
            );
          });
        });
      });
    });
  });
});

test("the number of a book stays at its middle, closed, carried and open", () => {
  [usual, sideFour].forEach((input) => {
    [14, 46, 69, 82, 101, 105, 110, 119, 130, 150].forEach((frame) => {
      const markup = drawReading({ frame, input });
      input.readingGroups.forEach(({ bookId }, index) => {
        const place = getPlace({ markup, name: "data-book-id", value: bookId });
        const key = getMarkedBox({
          markup,
          name: "data-book-key",
          value: bookId,
        })!;
        const where = `${input.startingShelf} f${frame} ${bookId}`;
        assert.ok(Math.abs((key.left + key.right) / 2 - place.x) < 0.01, where);
        assert.ok(Math.abs((key.top + key.bottom) / 2 - place.y) < 0.01, where);
        const isNumbered = getWordsFromMarkup(markup).some((word) => {
          return word.label === String(index + 1) && isInside(word, key);
        });
        assert.ok(isNumbered, where);
      });
    });
  });
});

test("the badge of a number covers the page that turns behind it", () => {
  paintThemes.forEach((themeName) => {
    [usual, sideFour].forEach((input) => {
      const frame = input === usual ? 124 : 134;
      const markup = drawReading({ frame, input, themeName });
      const ink = getPaintedInkFromMarkup(markup);
      input.readingGroups.forEach(({ bookId }) => {
        const [lastOfPage, badge] = [
          ink
            .map(({ data }) => {
              return data["data-page-turn"];
            })
            .lastIndexOf(bookId),
          ink.findIndex(({ data }) => {
            return data["data-book-key"] === bookId;
          }),
        ];
        assert.ok(lastOfPage >= 0 && badge > lastOfPage, `${themeName}`);
        assert.equal(ink[badge].opacity, 1, themeName);
        assert.match(ink[badge].color, /^#[\da-f]{6}$/i, themeName);
      });
    });
  });
});

test("title, count, readers and passage stand in the column of their table", () => {
  READING_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      const input = READING_INPUTS[name];
      const markup = drawReading({ frame: 150, input, themeName });
      const words = getWordsFromMarkup(markup).filter(({ top, bottom }) => {
        return top > 436 && bottom < 576;
      });
      const xs = input.readingGroups.map(({ bookId }) => {
        return getTableX({ markup, bookId });
      });
      const half = xs.length > 1 ? (xs[1] - xs[0]) / 2 : 300;
      const inColumns = xs.map((x) => {
        return words.filter(({ left, right }) => {
          return left >= x - half && right <= x + half;
        }).length;
      });
      const expected = input.showGroupCounts ? 5 : 4;
      assert.deepEqual(
        inColumns,
        xs.map(() => {
          return expected;
        }),
        `${themeName} ${name}`,
      );
    });
  });
});

test("the number of a title is right beside it", () => {
  READING_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      const input = READING_INPUTS[name];
      const markup = drawReading({ frame: 14, input, themeName });
      const words = getWordsFromMarkup(markup).filter(({ top }) => {
        return top > 436;
      });
      input.readingGroups.forEach(({ bookId }, index) => {
        const { label } = input.books.find(({ id }) => {
          return id === bookId;
        })!;
        const tableX = getTableX({ markup, bookId });
        const [number, title] = [String(index + 1), label].map((text) => {
          return words
            .filter((word) => {
              return word.label === text;
            })
            .sort((first, second) => {
              return (
                Math.abs((first.left + first.right) / 2 - tableX) -
                Math.abs((second.left + second.right) / 2 - tableX)
              );
            })[0];
        });
        const where = `${themeName} ${name} ${index}`;
        assert.ok(number && title, where);
        assert.ok(getDistance(number, title) <= 24, where);
      });
    });
  });
});

test("the shelf, the seats and the tables are quieter than the readers", () => {
  paintThemes.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = drawReading({ frame: 48, themeName });
    const getContrast = (name: string): number => {
      return Math.max(
        ...getMarkedInk({ markup, name }).map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        }),
      );
    };
    const reader = getContrast("data-reader-figure");
    ["data-reading-shelf", "data-reading-seat"].forEach((name) => {
      assert.ok(getContrast(name) <= reader + 1e-6, `${themeName} ${name}`);
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [usual, sideFour].forEach((input) => {
      [14, 60, 124, 150].forEach((frame) => {
        const markup = drawReading({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});
