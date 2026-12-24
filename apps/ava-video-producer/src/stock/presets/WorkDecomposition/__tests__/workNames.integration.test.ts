import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getPiecesFromMarkup,
  PAINT_THEMES,
  WORK_INPUTS,
  workStage,
  type DrawnPiece,
} from "./workStage";
import type { Input } from "../WorkDecomposition.schema";

const { draw } = workStage;

type Letters = Box & { label: string; baseline: number };

/** Every text of a frame: its letters' box, label and first baseline. */
function _getLetters(markup: string): Letters[] {
  return getDrawnStockPaintFromMarkup(markup).texts.map((text) => {
    const { left, top, right, bottom } = getLetterBoxFromDrawnText(text);
    const baseline = text.lines[0].baselineY ?? Number.NaN;
    return { left, top, right, bottom, label: text.label, baseline };
  });
}

/** Whether a text breaks only between its words. */
function _isWhole({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>): boolean {
  return getDrawnStockPaintFromMarkup(markup)
    .texts.filter(propEq("label", label))
    .some(({ lines }) => {
      return lines.map(prop("text")).join(" ") === label;
    });
}

/** The least a word or letter keeps from the edges of its piece. */
const SIDE_INSET = 2.9;
const TOP_INSET = 1;

/** A piece's box, smaller by the least insets. */
function _getRoom({ x, y, width, height }: Readonly<DrawnPiece>): Box {
  return {
    left: x + SIDE_INSET,
    top: y + TOP_INSET,
    right: x + width - SIDE_INSET,
    bottom: y + height - TOP_INSET,
  };
}

function _forEachPicture(
  check: (
    options: Readonly<{ input: Input; themeName: string; name: string }>,
  ) => void,
): void {
  Object.entries(WORK_INPUTS).forEach(([name, input]) => {
    PAINT_THEMES.forEach((themeName) => {
      check({ input, themeName, name: `${name} ${themeName}` });
    });
  });
}

test("each name is in its piece, or a letter leads from the piece to the list", () => {
  _forEachPicture(({ input, themeName, name }) => {
    const markup = draw({ frame: 150, input, themeName });
    const pieces = getPiecesFromMarkup(markup);
    assert.equal(pieces.length, input.workItems.length, name);
    const letters = _getLetters(markup);
    const inList = letters.filter(({ left }) => {
      return left > 620;
    });
    const lettered = pieces.flatMap((piece, index) => {
      const { label } = input.workItems[index];
      const inside = letters.filter((box) => {
        return isInside(box, _getRoom(piece));
      });
      if (
        inside.some((box) => {
          return box.label === label;
        })
      ) {
        assert.ok(_isWhole({ markup, label }), `${name}: ${label} is broken`);
        // The name and its value, or the name alone.
        assert.equal(inside.length, input.showEffortValues ? 2 : 1, name);
        return [];
      }
      const [mark] = inside;
      assert.ok(inside.length === 1, `${name}: ${piece.id} is not marked`);
      assert.match(mark.label, /^[A-F]$/, name);
      const listed = inList.find((box) => {
        return box.label === mark.label;
      });
      const row = inList.find((box) => {
        return (
          box.label === label &&
          listed !== undefined &&
          Math.abs(box.baseline - listed.baseline) < 1
        );
      });
      assert.ok(listed && row, `${name}: ${mark.label} is not in the list`);
      assert.ok(row.left > listed.right, `${name}: ${mark.label}`);
      return [mark.label];
    });
    assert.deepEqual(
      lettered,
      ["A", "B", "C", "D", "E", "F"].slice(0, lettered.length),
      name,
    );
  });
});

test("no words or marks run into each other or the edge in any theme", () => {
  _forEachPicture(({ input, themeName, name }) => {
    [30, 60, 79, 150].forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      const letters = _getLetters(markup);
      const lines = getPaintedInkFromMarkup(markup).filter(({ data }) => {
        return (
          data["data-cut"] !== undefined || data["data-bracket"] !== undefined
        );
      });
      letters.forEach((box, index) => {
        const where = `${name} f${frame} ${JSON.stringify(box)}`;
        assert.ok(box.left >= 0 && box.right <= 960, where);
        assert.ok(box.top >= 0 && box.bottom <= 600, where);
        letters.slice(index + 1).forEach((other) => {
          assert.ok(
            !isOverlapping(box, other),
            `${where} ${JSON.stringify(other)}`,
          );
        });
        lines.forEach((line) => {
          assert.ok(
            !isOverlapping(box, line),
            `${where} ${JSON.stringify(line)}`,
          );
        });
      });
    });
  });
});

test("the title and the total stand from the start and never move", () => {
  _forEachPicture(({ input, themeName, name }) => {
    const read = (frame: number) => {
      const letters = _getLetters(draw({ frame, input, themeName }));
      const find = (label: string) => {
        return letters.find((box) => {
          return box.label === label && box.left < 620;
        });
      };
      const total = input.workItems.reduce((sum, { effort }) => {
        return sum + effort;
      }, 0);
      return {
        title: find(input.parentLabel),
        unit: find(input.unitLabel),
        total: letters.find(({ label, baseline }) => {
          return label === String(total) && baseline > 524;
        }),
      };
    };
    const { title, unit, total } = read(37);
    assert.ok(title && unit, name);
    assert.ok(title.bottom < 206, `${name}: the title is over the slab`);
    assert.equal(total !== undefined, input.showEffortValues, name);
    if (total) {
      assert.equal(total.baseline, unit.baseline, name);
      const gap = unit.left - total.right;
      assert.ok(gap >= 4 && gap <= 40, `${name}: ${gap}`);
    }
    [60, 90, 150].forEach((frame) => {
      assert.deepEqual(read(frame), { title, unit, total }, name);
    });
  });
});

test("the settled pieces are outlined with the theme's own line", () => {
  const getWidths = (themeName: string) => {
    const markup = draw({ frame: 150, input: WORK_INPUTS.default, themeName });
    return [...markup.matchAll(/<rect[^>]*data-piece-id="[^>]*>/g)].map(
      ([attributes]) => {
        // SVG draws a line without a width 1 wide.
        return Number(/ stroke-width="([^"]*)"/.exec(attributes)?.[1] ?? 1);
      },
    );
  };
  const [plain, heavy] = ["classic", "heavy-lines"].map(getWidths);
  assert.ok(plain.length > 0);
  plain.forEach((width, index) => {
    assert.equal(width, 1);
    assert.ok(heavy[index] > width, `${heavy[index]}`);
  });
});

test("values off leaves every name and piece where it was", () => {
  const getPlaces = (input: Input) => {
    const markup = draw({ frame: 150, input });
    return {
      pieces: getPiecesFromMarkup(markup),
      names: _getLetters(markup).filter(({ label }) => {
        return !/^\d+$/.test(label);
      }),
    };
  };
  const { smallLast, smallLastWithoutValues } = WORK_INPUTS;
  assert.deepEqual(getPlaces(smallLastWithoutValues), getPlaces(smallLast));
});
