import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { DETAIL_INPUT_NAMES, DETAIL_INPUTS, detailStage } from "./detailStage";
import { listLineStrikes } from "./listLineStrikes";

const { draw, getTheme, paintThemes } = detailStage;

DETAIL_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, marks or lines in any theme: ${name}`, () => {
    const input = DETAIL_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [39, 60, 82, 105, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
        assert.deepEqual(listLineStrikes(markup), [], where);
      });
    });
  });
});

test("every word can be read on the ground in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [39, 60, 150].forEach((frame) => {
      const markup = draw({ frame, input: DETAIL_INPUTS.default, themeName });
      assert.deepEqual(
        listFaintWords({ markup, ground }),
        [],
        `${themeName} f${frame}`,
      );
    });
  });
});

test("every point has its own number, clear of all points", () => {
  paintThemes.forEach((themeName) => {
    DETAIL_INPUT_NAMES.forEach((name) => {
      const input = DETAIL_INPUTS[name];
      const markup = draw({ frame: 150, input, themeName });
      const where = `${name} ${themeName}`;
      const numbers = getWordsFromMarkup(markup).filter(({ left, label }) => {
        return left < 470 && /^\d$/.test(label);
      });
      assert.deepEqual(
        numbers.map(({ label }) => {
          return Number(label);
        }),
        input.vertices.map((_vertex, index) => {
          return index + 1;
        }),
        where,
      );
      const marks = getPaintedInkFromMarkup(markup).filter(({ data }) => {
        return data["data-source-vertex"] !== undefined;
      });
      const plot = { left: 32, top: 166, right: 468, bottom: 596 };
      numbers.forEach((number) => {
        assert.ok(isInside(number, plot), `${where} ${number.label}`);
        marks.forEach((mark) => {
          assert.ok(!isOverlapping(number, mark), `${where} ${number.label}`);
        });
      });
    });
  });
});

test("the drawing stays left of the list in the heaviest lines", () => {
  paintThemes.forEach((themeName) => {
    [60, 104, 150].forEach((frame) => {
      const ink = getPaintedInkFromMarkup(
        draw({ frame, input: DETAIL_INPUTS.dense, themeName }),
      );
      const box = getUnion(
        ink.filter(({ data }) => {
          return data["data-detail-plot"] !== undefined;
        }),
      )!;
      const where = `${themeName} f${frame} ${JSON.stringify(box)}`;
      assert.ok(box.right < 474 && box.left > 20 && box.top > 160, where);
    });
  });
});

test("the original and a removed point never stand out like a kept one", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const ink = getPaintedInkFromMarkup(
      draw({ frame: 150, input: DETAIL_INPUTS.default, themeName }),
    );
    const getContrast = ([name, value]: readonly [string, string?]): number => {
      const contrasts = ink.flatMap(({ data, color, opacity }) => {
        const isWanted =
          value === undefined ? data[name] !== undefined : data[name] === value;
        return isWanted && color !== ground
          ? [getPaintedContrast({ fill: color, opacity, ground })]
          : [];
      });
      assert.ok(contrasts.length > 0, `${themeName} ${name}`);
      return Math.max(...contrasts);
    };
    const kept = getContrast(["data-vertex-state", "kept"]);
    const removed = getContrast(["data-vertex-state", "removed"]);
    const original = getContrast(["data-original-trace"]);
    assert.ok(removed <= kept + 0.01, `${themeName} ${removed} ${kept}`);
    assert.ok(original <= kept + 0.01, `${themeName} ${original} ${kept}`);
    assert.ok(removed > 1.15 && original > 1.1, `${themeName} can be seen`);
  });
});
