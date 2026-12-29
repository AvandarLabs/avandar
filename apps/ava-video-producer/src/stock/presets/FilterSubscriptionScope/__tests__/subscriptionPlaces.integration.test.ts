import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getViewSides,
  getViewWords,
  SUBSCRIPTION_INPUTS,
  subscriptionStage,
} from "./subscriptionStage";

const { draw, getTheme, paintThemes } = subscriptionStage;

/** The least room between the mark of a row and its number and value. */
const MARK_ROOM = 8;
/** The most room between the last row and the sum of the rows. */
const NEAR = 64;
const NAMES = ["default", "minimum", "dense", "changed", "middleFree"] as const;

function _getMarked({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[name] !== undefined;
  });
}

test("line and pulse keep off words and off the end that stays open", () => {
  paintThemes.forEach((themeName) => {
    NAMES.forEach((name) => {
      const input = SUBSCRIPTION_INPUTS[name];
      [48, 55.5, 60, 64, 69, 100].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        const markup = draw({ frame, input, themeName });
        const lines = ["data-rail", "data-pulse"].flatMap((mark) => {
          return _getMarked({ markup, name: mark });
        });
        assert.ok(lines.length > 0, where);
        const open = _getMarked({ markup, name: "data-end" }).filter(
          ({ data }) => {
            return data["data-end"] === "open";
          },
        );
        assert.ok(open.length > 0, where);
        const others = [...getWordsFromMarkup(markup), ...open];
        lines.forEach((line) => {
          others.forEach((other) => {
            assert.ok(!isOverlapping(line, other), where);
          });
        });
      });
    });
  });
});

test("every end of the line stands on the middle of its own view", () => {
  NAMES.forEach((name) => {
    const input = SUBSCRIPTION_INPUTS[name];
    const markup = draw({ frame: 100, input });
    input.views.forEach((view, index) => {
      const { left, right } = getViewSides({ input, index });
      const lines = _getMarked({ markup, name: "data-rail" }).filter(
        ({ data }) => {
          return data["data-rail"] === view.id;
        },
      );
      assert.equal(lines.length > 0, view.subscribed, `${name} ${view.id}`);
      if (view.subscribed) {
        const last = lines.reduce((lowest, line) => {
          return line.bottom > lowest.bottom ? line : lowest;
        });
        const middle = (last.left + last.right) / 2;
        assert.ok(Math.abs(middle - (left + right) / 2) < 0.01, name);
      }
    });
  });
});

test("the mark of a row that is out is 8 units clear of number and value", () => {
  paintThemes.forEach((themeName) => {
    (["default", "dense"] as const).forEach((name) => {
      const input = SUBSCRIPTION_INPUTS[name];
      [86, 96, 165].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} ${name} f${frame}`;
        const marks = _getMarked({ markup, name: "data-excluded-mark" });
        const words = getViewWords({ markup, input, index: 0 });
        const own = marks.filter(({ left }) => {
          return left < getViewSides({ input, index: 0 }).right;
        });
        assert.ok(own.length > 0, where);
        own.forEach((mark) => {
          words.forEach((word) => {
            const isLevel =
              word.top < mark.bottom + 2 && word.bottom > mark.top - 2;
            const room = Math.max(
              mark.left - word.right,
              word.left - mark.right,
            );
            assert.ok(
              !isLevel || room >= MARK_ROOM,
              `${where} ${word.label} ${room}`,
            );
          });
        });
      });
    });
  });
});

test("the sum stands right under the last row, in every view alike", () => {
  paintThemes.forEach((themeName) => {
    const input = SUBSCRIPTION_INPUTS.default;
    const markup = draw({ frame: 150, input, themeName });
    const tops = ["5 items", "5 items", "10 items"].map((label, index) => {
      const words = getViewWords({ markup, input, index });
      const sum = words.findIndex(propEq("label", label));
      assert.ok(sum > 0, `${themeName} ${label}`);
      const { top, bottom } = words[sum];
      assert.ok(top - words[sum - 1].bottom < NEAR, themeName);
      return bottom;
    });
    assert.equal(new Set(tops).size, 1, themeName);
  });
});

test("every word is readable, also in a row that is out", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "dense"] as const).forEach((name) => {
      [45, 69, 86, 88, 165].forEach((frame) => {
        const input = SUBSCRIPTION_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});
