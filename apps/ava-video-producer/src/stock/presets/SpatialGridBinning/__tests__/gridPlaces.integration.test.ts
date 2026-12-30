import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { cloneElement, createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../../../../tests/helpers/listStruckWords";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getMarkupWithoutTokens,
  getResultBox,
  getTokensFromMarkup,
  GRID_INPUT_NAMES,
  GRID_INPUTS,
  gridStage,
} from "./gridStage";
import { listCoveredWords } from "./listCoveredWords";

const { draw, getTheme, paintThemes } = gridStage;

/**
 * A frame with a square in the place of each circle, small enough to lie in
 * it. `listFaintWords` looks for the ground of a word among rects only.
 */
function _getMarkupWithSquares(markup: string): string {
  return markup
    .replaceAll(/<circle ([^>]*)>/g, (tag) => {
      const read = (attribute: string): string => {
        return tag.match(new RegExp(` ${attribute}="([^"]*)"`))![1];
      };
      const [x, y, r] = ["cx", "cy", "r"].map((attribute) => {
        return Number(read(attribute));
      });
      const reach = r * 0.7;
      const size = `width="${2 * reach}" height="${2 * reach}"`;
      return `<rect x="${x - reach}" y="${y - reach}" ${size} fill="${read("fill")}">`;
    })
    .replaceAll("</circle>", "</rect>");
}

GRID_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or tokens: ${name}`, () => {
    const input = GRID_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [47, 62, 90, 150].forEach((frame) => {
        const where = `${themeName} f${frame}`;
        const markup = draw({ frame, input, themeName });
        const still = getMarkupWithoutTokens(markup);
        const straight = getMarkupWithoutHandDrawnLines(still).replaceAll(
          /<circle [^>]*><\/circle>/g,
          "",
        );
        assert.deepEqual(listCoveredWords(markup), [], where);
        assert.deepEqual(listStruckWords(still), [], where);
        assert.deepEqual(listWordClashes({ markup: straight }), [], where);
      });
    });
  });
});

test("every number of a token is whole inside it", () => {
  ["dense", "spread", "default"].forEach((name) => {
    const input = GRID_INPUTS[name as keyof typeof GRID_INPUTS];
    paintThemes.forEach((themeName) => {
      const markup = draw({ frame: 150, input, themeName });
      const tokens = getTokensFromMarkup(markup);
      const words = getWordsFromMarkup(markup);
      tokens.forEach(({ x, y, id }) => {
        const where = `${themeName} ${name} ${id}`;
        const number = words.find((word) => {
          return isInside({ left: x, right: x, top: y, bottom: y }, word);
        });
        const index = input.points.findIndex(propEq("id", id));
        assert.equal(number?.label, String(index + 1), where);
        const reach = Math.hypot(
          Math.max(x - number!.left, number!.right - x),
          Math.max(y - number!.top, number!.bottom - y),
        );
        assert.ok(reach <= 11, `${where} ${reach}`);
      });
    });
  });
});

test("everything of a box stays inside it, whole", () => {
  GRID_INPUT_NAMES.forEach((name) => {
    const input = GRID_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const words = getWordsFromMarkup(draw({ frame: 150, input, themeName }));
      Array.from({ length: input.grid.columns ** 2 }, (_, index) => {
        const box = getResultBox({ index, input });
        const own = words.filter((word) => {
          return isOverlapping(word, box);
        });
        own.forEach((word) => {
          const where = `${themeName} ${name} ${index} ${word.label}`;
          assert.ok(isInside(word, box), where);
        });
      });
    });
  });
});

test("words can be read on their shade, on every kind of theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "dense", "minimum"] as const).forEach((name) => {
      const input = GRID_INPUTS[name];
      [47, 79, 81, 100, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} ${name} f${frame}`;
        const squares = _getMarkupWithSquares(markup);
        assert.deepEqual(
          listFaintWords({ markup: squares, ground }),
          [],
          where,
        );
      });
    });
  });
});

test("counts and keys can be read in a very light accent", () => {
  const { ground } = getTheme("classic").semantic.color;
  const stage = gridStage.makeElement({
    frame: 150,
    input: GRID_INPUTS.dense,
  }) as ReactElement<{ children: ReactElement<{ accent: string }> }>;
  const { children } = stage.props;
  const light = cloneElement(stage, {
    children: cloneElement(children, { accent: "#ffffff" }),
  });
  const markup = renderToStaticMarkup(createElement("svg", {}, light));
  const squares = _getMarkupWithSquares(markup);
  assert.deepEqual(listFaintWords({ markup: squares, ground }), []);
});

test("a ghost and a waiting sign are seen and never stronger", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const inks = getPaintedInkFromMarkup(
      draw({ frame: 60, input: GRID_INPUTS.default, themeName }),
    );
    const getStrength = (name: string): number => {
      return Math.max(
        ...inks.flatMap(({ data, color, opacity }) => {
          return data[name] === undefined
            ? []
            : [getPaintedContrast({ fill: color, opacity, ground })];
        }),
      );
    };
    const token = getStrength("data-count-token");
    assert.ok(getStrength("data-source-ghost") <= token, themeName);
    assert.ok(getStrength("data-waiting") > 1.5, themeName);
    assert.ok(getStrength("data-source-cell") > 1.1, themeName);
  });
});

test("everything stays on the stage in the wildest lines", () => {
  ["wildest-lines", "thickest-lines"].forEach((themeName) => {
    GRID_INPUT_NAMES.forEach((name) => {
      [47, 62, 90, 150].forEach((frame) => {
        const markup = draw({ frame, input: GRID_INPUTS[name], themeName });
        getPaintedInkFromMarkup(markup).forEach((ink) => {
          const where = `${themeName} ${name} ${JSON.stringify(ink)}`;
          assert.ok(ink.left >= 0 && ink.right <= 960, where);
          assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
        });
      });
    });
  });
});
