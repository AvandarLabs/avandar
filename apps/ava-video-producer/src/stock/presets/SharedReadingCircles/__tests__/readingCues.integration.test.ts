import assert from "node:assert/strict";
import test from "node:test";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawReading,
  getMarkedBox,
  getMarkedInk,
  getPlace,
  getTableFrames,
  getTableX,
  listTexts,
  READING_INPUT_NAMES,
  READING_INPUTS,
  readingStage,
} from "./readingStage";
import type { Input } from "../SharedReadingCircles.schema";

const { timingThemes } = readingStage;
const {
  default: usual,
  changed,
  frontFour,
  sideFour,
  sideThree,
} = READING_INPUTS;
const TABLE_Y = 318;

/** The books that a frame paints, one entry for each. */
function _listBooks(markup: string): string[] {
  return Array.from(markup.matchAll(/data-book-id="([^"]*)"/g), ([, id]) => {
    return id;
  });
}

/** The groups whose count and readers can be seen at their table. */
function _listNamedGroups({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): string[] {
  return Array.from(
    markup.matchAll(new RegExp(`${name}="([^"]*)"`, "g")),
    ([, id]) => {
      return id;
    },
  );
}

function _getBookWidth({
  markup,
  bookId,
}: Readonly<{ markup: string; bookId: string }>): number {
  const { left, right } = getMarkedBox({
    markup,
    name: "data-book-cover",
    value: bookId,
  })!;
  return right - left;
}

test("the shelf opens with all books in a lane of its own, and no count", () => {
  timingThemes.forEach((themeName) => {
    [usual, frontFour, sideFour, changed].forEach((input) => {
      const markup = drawReading({ frame: 14, input, themeName });
      const where = `${themeName} ${input.books.length}`;
      assert.deepEqual(
        _listBooks(markup),
        input.readingGroups.map(({ bookId }) => {
          return bookId;
        }),
        where,
      );
      const shelf = getMarkedInk({ markup, name: "data-reading-shelf" });
      assert.ok(shelf.length > 0, where);
      input.readingGroups.forEach(({ bookId }) => {
        const table = getMarkedBox({
          markup,
          name: "data-reading-table",
          value: bookId,
        })!;
        shelf.forEach((line) => {
          assert.ok(
            line.bottom < table.top || line.right < table.left,
            `${where} shelf beside ${bookId}`,
          );
        });
      });
      const texts = listTexts({ frame: 14, input, themeName });
      assert.ok(
        !texts.some((text) => {
          return text.includes(" / ");
        }),
        where,
      );
      assert.deepEqual(
        _listNamedGroups({ markup, name: "data-group-readers" }),
        [],
      );
    });
  });
});

test("no book is added or lost on the way, open, or while a page turns", () => {
  READING_INPUT_NAMES.forEach((name) => {
    const input = READING_INPUTS[name];
    getQuarterFrames({ from: 12, to: 150 }).forEach((frame) => {
      const markup = drawReading({ frame, input });
      const books = _listBooks(markup);
      assert.equal(books.length, input.books.length, `${name} f${frame}`);
      assert.equal(new Set(books).size, books.length, `${name} f${frame}`);
    });
  });
});

test("each book stands on its table when its carrier's turn is over", () => {
  timingThemes.forEach((themeName) => {
    [usual, frontFour, sideFour, sideThree].forEach((input) => {
      input.readingGroups.forEach(({ bookId, learnerIds }, index) => {
        const { lift, landed } = getTableFrames({ input, index });
        const read = (frame: number) => {
          const markup = drawReading({ frame, input, themeName });
          return {
            book: getPlace({ markup, name: "data-book-id", value: bookId }),
            reader: getPlace({
              markup,
              name: "data-reader-id",
              value: learnerIds[0],
            }),
            tableX: getTableX({ markup, bookId }),
          };
        };
        const [resting, before, after, late] = [
          lift,
          landed - 1,
          landed,
          150,
        ].map(read);
        const where = `${themeName} ${input.startingShelf} ${index}`;
        assert.deepEqual(resting.book, read(12).book, `${where} on the shelf`);
        assert.ok(before.book.y < TABLE_Y - 0.01, `${where} not there yet`);
        [after, late].forEach(({ book, tableX }) => {
          assert.ok(Math.abs(book.x - tableX) < 1e-6, where);
          assert.ok(Math.abs(book.y - TABLE_Y) < 1e-6, where);
        });
        assert.deepEqual(after.reader, late.reader, `${where} seated`);
      });
    });
  });
});

test("the carrier's hand is on the book from the lift to the landing", () => {
  [usual, frontFour, sideFour, sideThree, changed].forEach((input) => {
    input.readingGroups.forEach(({ bookId, learnerIds: [carrier] }, index) => {
      const { lift, landed } = getTableFrames({ input, index });
      const edge = input.startingShelf === "front" ? 22 : -22;
      getQuarterFrames({ from: lift, to: landed }).forEach((frame) => {
        const markup = drawReading({ frame, input });
        const book = getPlace({ markup, name: "data-book-id", value: bookId });
        const reader = getPlace({
          markup,
          name: "data-reader-id",
          value: carrier,
        });
        const arm = markup.match(
          new RegExp(`data-reading-hand="${carrier}"[^>]*><path d="([^"]*)"`),
        );
        const where = `${input.startingShelf} ${index} f${frame}`;
        assert.ok(arm, where);
        const [x, y] = arm[1]
          .match(/-?[\d.]+(?:e-?\d+)?/g)!
          .map(Number)
          .slice(-2);
        const distance = Math.hypot(
          reader.x + x - book.x - edge,
          reader.y + y - book.y + 12,
        );
        assert.ok(distance <= 3, `${where} ${distance}`);
      });
    });
  });
});

type Table = { input: Input; index: number; themeName?: string };

type TableView = {
  markup: string;
  /** How wide the book is. */
  width: number;
  isNamed: boolean;
  isCounted: boolean;
  seats: Array<{ x: number; y: number }>;
};

/** What a frame shows at one table. */
function _readTable({
  frame,
  table: { input, index, themeName },
}: Readonly<{ frame: number; table: Table }>): TableView {
  const markup = drawReading({ frame, input, themeName });
  const { bookId, learnerIds } = input.readingGroups[index];
  const isShown = (name: string): boolean => {
    return _listNamedGroups({ markup, name }).includes(bookId);
  };
  return {
    markup,
    width: _getBookWidth({ markup, bookId }),
    isNamed: isShown("data-group-readers"),
    isCounted: isShown("data-group-count"),
    seats: learnerIds.map((value) => {
      return getPlace({ markup, name: "data-reader-id", value });
    }),
  };
}

/** The numbers of a table's readers, as the roster gives them. */
function _getReaderNumbers({ input, index }: Readonly<Table>): string {
  return input.readingGroups[index].learnerIds
    .map((id) => {
      return (
        input.learners.findIndex((learner) => {
          return learner.id === id;
        }) + 1
      );
    })
    .join(",");
}

function _assertOpening(table: Readonly<Table>): void {
  const { input, index, themeName } = table;
  const { opening, opened } = getTableFrames({ input, index });
  const where = `${themeName} ${input.startingShelf} ${index}`;
  const [shelved, landed, started, before, after, late] = [
    14,
    opening,
    opening + 2,
    opened - 0.25,
    opened,
    150,
  ].map((frame) => {
    return _readTable({ frame, table });
  });
  assert.equal(landed.width, shelved.width, `${where} still closed`);
  assert.ok(started.width > shelved.width, `${where} opens`);
  assert.ok(before.width < late.width, `${where} still opens`);
  assert.equal(after.width, late.width, `${where} open`);
  assert.ok(!before.isNamed && !before.isCounted, `${where} not told yet`);
  assert.ok(after.isNamed, `${where} readers`);
  assert.equal(after.isCounted, input.showGroupCounts, `${where} count`);
  assert.deepEqual(after.seats, late.seats, `${where} seated`);
  const texts = listTexts({ frame: opened, input, themeName });
  assert.ok(
    texts.some((text) => {
      return text.replaceAll(" ", "") === _getReaderNumbers(table);
    }),
    `${where} in ${texts.join("; ")}`,
  );
  listWordOpacities(after.markup).forEach(({ label, opacity }) => {
    assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
  });
}

test("a book opens once it has landed, and its readers show when it is open", () => {
  timingThemes.forEach((themeName) => {
    [usual, frontFour, sideFour, changed].forEach((input) => {
      input.readingGroups.forEach((_, index) => {
        _assertOpening({ input, index, themeName });
      });
    });
  });
});

test("one page turns at each table, and its passage comes with it", () => {
  timingThemes.forEach((themeName) => {
    [usual, frontFour, sideFour, changed].forEach((input) => {
      const { turn, turned } = getTableFrames({ input, index: 0 });
      const passages = input.books.map(({ pageLabel }) => {
        return pageLabel;
      });
      const where = `${themeName} ${input.startingShelf}`;
      const readPages = (frame: number) => {
        return _listNamedGroups({
          markup: drawReading({ frame, input, themeName }),
          name: "data-page-turn",
        });
      };
      getQuarterFrames({ from: turn - 4, to: turned + 4 }).forEach((frame) => {
        const pages = readPages(frame);
        const isTurning = frame > turn && frame < turned;
        assert.equal(
          pages.length,
          isTurning ? input.books.length : 0,
          `${where} f${frame}`,
        );
        assert.equal(new Set(pages).size, pages.length, `${where} f${frame}`);
      });
      [
        { frame: turn - 0.25, isShown: false },
        { frame: turn, isShown: true },
        { frame: 150, isShown: true },
      ].forEach(({ frame, isShown }) => {
        const texts = listTexts({ frame, input, themeName });
        passages.forEach((passage) => {
          assert.equal(texts.includes(passage), isShown, `${where} f${frame}`);
        });
      });
    });
  });
});

test("the shelf is gone in the hold and leaves once it is empty", () => {
  timingThemes.forEach((themeName) => {
    READING_INPUT_NAMES.forEach((name) => {
      const input: Input = READING_INPUTS[name];
      const lastLift = getTableFrames({
        input,
        index: input.books.length - 1,
      }).lift;
      const where = `${themeName} ${name}`;
      getMarkedInk({
        markup: drawReading({ frame: lastLift, input, themeName }),
        name: "data-reading-shelf",
      }).forEach(({ opacity }) => {
        assert.equal(opacity, 1, `${where} still in use`);
      });
      [142, 150, 165].forEach((frame) => {
        const markup = drawReading({ frame, input, themeName });
        assert.doesNotMatch(markup, /data-reading-shelf/, where);
      });
    });
  });
});

test("the switch takes the totals and the table counts, and nothing else", () => {
  [usual, sideFour].forEach((input) => {
    [14, 72, 118, 150].forEach((frame) => {
      const [shown, hidden] = [true, false].map((showGroupCounts) => {
        return listTexts({ frame, input: { ...input, showGroupCounts } });
      });
      const isTold = frame >= getTableFrames({ input, index: 0 }).opened;
      const counts = [
        String(input.books.length),
        String(input.learners.length),
        ...(isTold
          ? input.readingGroups.map(({ learnerIds }) => {
              return `${learnerIds.length} / ${input.learners.length}`;
            })
          : []),
      ];
      assert.deepEqual(
        [...hidden, ...counts].sort(),
        [...shown].sort(),
        `${input.startingShelf} f${frame}`,
      );
    });
  });
});

test("a slower tempo gives the seats more time and moves no cue", () => {
  const themes = [undefined, "slow-tempo"];
  const [usualChair, slowChair] = themes.map((themeName) => {
    const markup = drawReading({ frame: 60, themeName });
    return getPlace({ markup, name: "data-reading-seat", value: "b" }).y;
  });
  const atTable = getPlace({
    markup: drawReading({ frame: 94 }),
    name: "data-reading-seat",
    value: "b",
  }).y;
  assert.ok(slowChair < usualChair && usualChair < atTable);
  [14, 94, 108, 116, 132, 150].forEach((frame) => {
    const [first, second] = themes.map((themeName) => {
      return drawReading({ frame, themeName });
    });
    assert.equal(first, second, `f${frame}`);
  });
});

test("the picture is settled from f142 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    READING_INPUT_NAMES.forEach((name) => {
      const input = READING_INPUTS[name];
      const read = (frame: number) => {
        return drawReading({ frame, input, themeName });
      };
      [142, 143.25, 148].forEach((frame) => {
        assert.equal(read(frame), read(150), `${themeName} ${name} f${frame}`);
      });
    });
  });
});
