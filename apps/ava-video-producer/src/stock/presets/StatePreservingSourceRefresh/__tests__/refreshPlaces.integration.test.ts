import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { REFRESH_INPUTS, refreshStage } from "./refreshStage";

const { draw, getTheme, paintThemes } = refreshStage;

/** The measured fonts have no letters for the words of the dense input. */
function _isDrawingEveryScript(themeName: string): boolean {
  return getTheme(themeName).semantic.text.graphic.data.fontId === "arial";
}

test("no words run into words, marks or the edge in any theme", () => {
  (["default", "dense", "fourRows"] as const).forEach((name) => {
    const input = REFRESH_INPUTS[name];
    paintThemes
      .filter((themeName) => {
        return name !== "dense" || _isDrawingEveryScript(themeName);
      })
      .forEach((themeName) => {
        [105, 139].forEach((frame) => {
          const markup = draw({ frame, input, themeName });
          const where = `${name} ${themeName} f${frame}`;
          assert.deepEqual(listWordClashes({ markup }), [], where);
        });
      });
  });
});

test("rail, marks, cases and people's panels keep apart under any lines", () => {
  paintThemes.forEach((themeName) => {
    const markup = draw({
      frame: 150,
      input: REFRESH_INPUTS.fourRows,
      themeName,
    });
    const ink = getPaintedInkFromMarkup(markup);
    const boxes = ["source-row", "planned", "case-shell"].flatMap((name) => {
      const key = `data-${name}`;
      const values = new Set(
        ink.flatMap(({ data }) => {
          return data[key] ?? [];
        }),
      );
      return [...values].map((value) => {
        const box = getUnion(
          ink.filter(({ data, top }) => {
            return data[key] === value && (name !== "planned" || top < 210);
          }),
        );
        return { name: `${name} ${value}`, box };
      });
    });
    boxes.forEach(({ box, name }, index) => {
      boxes.slice(index + 1).forEach((other) => {
        assert.ok(
          !box || !other.box || !isOverlapping(box, other.box),
          `${themeName}: ${name} / ${other.name}`,
        );
      });
    });
  });
});

test("every word is readable on what is painted under it in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [67, 138, 139].forEach((frame) => {
      const input = REFRESH_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("a row that stays as it is never stands out more than one that changes", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = draw({
      frame: 105,
      input: REFRESH_INPUTS.default,
      themeName,
    });
    const [same, changed] = ["same", "changed"].map((kind) => {
      return Math.max(
        ...getPaintedInkFromMarkup(markup).flatMap(
          ({ data, color, opacity }) => {
            return data["data-planned"] === kind
              ? [getPaintedContrast({ fill: color, opacity, ground })]
              : [];
          },
        ),
      );
    });
    assert.ok(same < changed, `${themeName}: ${same} against ${changed}`);
    const words = getWordContrastsFromMarkup({ markup, ground });
    assert.ok(words.length > 10);
  });
});

test("labels follow the theme's type scale as far as they have room", () => {
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      draw({ frame: 150, input: REFRESH_INPUTS.default, themeName }),
    );
    return ["Site A North", "In review", "After", "2"].map((label) => {
      return texts.find(propEq("label", label))?.fontSize;
    });
  };
  assert.deepEqual(getSizes("classic"), [12, 12, 14, 16]);
  getSizes("classic-type-20-spaced-0").forEach((size) => {
    assert.ok(size && size > 14, `${size}`);
  });
});
