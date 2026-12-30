import assert from "node:assert/strict";
import test from "node:test";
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
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import { getReleasePlace } from "../PublicMap/getReleasePlace";
import {
  getCard,
  getPublicMarkup,
  getReleasesFromMarkup,
  SUPPRESSION_INPUT_NAMES,
  SUPPRESSION_INPUTS,
  suppressionStage,
} from "./suppressionStage";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";
import type { Release } from "./suppressionStage";

const { draw, getTheme, paintThemes } = suppressionStage;

/** The words of a frame without the counts that are released. */
function _getOtherWords({
  markup,
  releases,
}: Readonly<{ markup: string; releases: readonly Release[] }>): Word[] {
  return getWordsFromMarkup(markup).filter((word) => {
    return !releases.some((release) => {
      const { left, top, label } = release.word;
      const isThere = word.left === left && word.top === top;
      return isThere && word.label === label;
    });
  });
}

SUPPRESSION_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or edges: ${name}`, () => {
    const input = SUPPRESSION_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [43, 60, 70, 150].forEach((frame) => {
        const where = `${themeName} f${frame}`;
        const markup = draw({ frame, input, themeName });
        const straight = getMarkupWithoutHandDrawnLines(markup).replaceAll(
          /<circle [^>]*><\/circle>/g,
          "",
        );
        assert.deepEqual(listStruckWords(markup), [], where);
        assert.deepEqual(listWordClashes({ markup: straight }), [], where);
      });
    });
  });
});

test("everything of a cell stays inside its card, whole", () => {
  SUPPRESSION_INPUT_NAMES.forEach((name) => {
    const input = SUPPRESSION_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const markup = draw({ frame: 150, input, themeName });
      const words = getWordsFromMarkup(markup);
      const signs = getPaintedInkFromMarkup(getPublicMarkup(markup)).filter(
        ({ data }) => {
          return data["data-public-sign"] !== undefined;
        },
      );
      const cards = input.cells.flatMap((_, index) => {
        return [
          getCard({ index, isPublic: false }),
          getCard({ index, isPublic: true }),
        ];
      });
      [...words, ...signs].forEach((item) => {
        const card = cards.find((other) => {
          return isOverlapping(item, other);
        });
        const where = `${themeName} ${name} ${JSON.stringify(item)}`;
        assert.ok(!card || isInside(item, card), where);
      });
    });
  });
});

test("a count on its way shows nothing over an edge, a word or a gate", () => {
  (["released", "default"] as const).forEach((name) => {
    const input = SUPPRESSION_INPUTS[name];
    ["classic", "inter-studio", "classic-type-96-spaced-0.4", "thickest-lines"]
      .concat("overshooting-travel")
      .filter((themeName) => {
        return suppressionStage.themeNames.includes(themeName);
      })
      .forEach((themeName) => {
        const settled = getPaintedInkFromMarkup(
          getMarkupWithoutHandDrawnLines(
            draw({ frame: 165, input, themeName }),
          ),
        );
        // Every straight line of cards, panel, gates and signs.
        const lines = settled.filter(({ left, right, top, bottom }) => {
          return right - left < 14 || bottom - top < 14;
        });
        getQuarterFrames({ from: 71, to: 111 }).forEach((frame) => {
          const markup = draw({ frame, input, themeName });
          const releases = getReleasesFromMarkup(markup);
          const others = _getOtherWords({ markup, releases });
          releases.forEach(({ index, word, visible }, order) => {
            const where = `${themeName} ${name} f${frame} ${word.label}`;
            visible.forEach((part) => {
              const struck = [...others, ...lines].filter((item) => {
                return isOverlapping(part, item);
              });
              assert.deepEqual(struck, [], where);
              const touched = input.cells.flatMap((_, cell) => {
                return [false, true].flatMap((isPublic) => {
                  const card = getCard({ index: cell, isPublic });
                  const isOwn = isPublic && cell === index;
                  return isOverlapping(part, card) && !isOwn ? [cell] : [];
                });
              });
              assert.deepEqual(touched, [], where);
            });
            releases.slice(order + 1).forEach((other) => {
              assert.ok(!isOverlapping(word, other.word), where);
            });
          });
        });
      });
  });
});

test("every public card stands where its place says", () => {
  const input = SUPPRESSION_INPUTS.dense;
  const tiles = [
    ...draw({ frame: 150, input }).matchAll(/<rect data-public-tile[^>]*>/g),
  ].map(([tag]) => {
    return ["x", "y", "width", "height"].map((name) => {
      return Number(tag.match(new RegExp(` ${name}="([^"]*)"`))![1]);
    });
  });
  const cards = input.cells.map((_, index) => {
    const { left, top, right, bottom } = getCard({ index, isPublic: true });
    return [left, top, right - left, bottom - top];
  });
  assert.deepEqual(tiles, cards);
});

test("counts in one lane stay apart under the steepest curve", () => {
  const released = makePublicCellsFromInput(SUPPRESSION_INPUTS.released);
  const easing = (progress: number): number => {
    return progress < 0.5
      ? 32 * progress ** 6
      : 1 - (2 - 2 * progress) ** 6 / 2;
  };
  getQuarterFrames({ from: 71, to: 111 }).forEach((frame) => {
    [0, 2, 4].forEach((first) => {
      const [behind, ahead] = [first, first + 1].map((order) => {
        return getReleasePlace({ released, order, frame, easing, restRise: 7 });
      });
      // The widest count takes up to 64.
      const isApart = ahead.x - behind.x >= 64;
      assert.ok(isApart, `f${frame} ${ahead.x - behind.x}`);
    });
  });
});

test("a count on its way is seen for most of it", () => {
  const input = SUPPRESSION_INPUTS.default;
  const numWhole = getQuarterFrames({ from: 71, to: 90 }).filter((frame) => {
    const [{ word, visible }] = getReleasesFromMarkup(draw({ frame, input }));
    return visible.some((part) => {
      return (
        part.right - part.left >= word.right - word.left - 0.01 &&
        part.bottom - part.top >= word.bottom - word.top - 0.01
      );
    });
  }).length;
  assert.ok(numWhole > 45, String(numWhole));
});

test("words can be read on their card, on every kind of theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "dense", "changed"] as const).forEach((name) => {
      const input = SUPPRESSION_INPUTS[name];
      [43, 85, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        assert.deepEqual(
          listFaintWords({ markup, ground }),
          [],
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});

test("signs are seen, and none is stronger than a released count", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = draw({
      frame: 150,
      input: SUPPRESSION_INPUTS.default,
      themeName,
    });
    const inks = getPaintedInkFromMarkup(getPublicMarkup(markup));
    const getStrength = (state: string): number => {
      return Math.max(
        ...inks.flatMap(({ data, color, opacity }) => {
          return data["data-public-sign"] === state
            ? [getPaintedContrast({ fill: color, opacity, ground })]
            : [];
        }),
      );
    };
    const [, fill] = markup
      .slice(markup.indexOf("<g data-release-cell="))
      .match(/ fill="(#[^"]*)"/)!;
    const released = getPaintedContrast({ fill, opacity: 1, ground });
    ["suppressed", "zero", "missing"].forEach((state) => {
      const strength = getStrength(state);
      assert.ok(strength > 2, `${themeName} ${state} ${strength}`);
      assert.ok(strength <= released + 0.01, `${themeName} ${state}`);
    });
  });
});

test("everything stays on the stage in the wildest lines", () => {
  ["wildest-lines", "thickest-lines"].forEach((themeName) => {
    SUPPRESSION_INPUT_NAMES.forEach((name) => {
      [43, 62, 100, 150].forEach((frame) => {
        const input = SUPPRESSION_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((ink) => {
          const where = `${themeName} ${name} ${JSON.stringify(ink)}`;
          assert.ok(ink.left >= 0 && ink.right <= 960, where);
          assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
        });
      });
    });
  });
});
