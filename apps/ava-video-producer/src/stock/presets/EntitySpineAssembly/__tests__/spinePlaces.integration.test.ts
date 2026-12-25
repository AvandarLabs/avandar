import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawSpine,
  getPlacesFromWords,
  getSpineInk,
  getSpineWords,
  SPINE_INPUTS,
  spineStage,
  type SpineShot,
} from "./spineStage";

const { getTheme, paintThemes } = spineStage;

/** One frame of every state in which nothing moves. */
const RESTING_FRAMES = [12, 63, 88, 100, 112, 135, 150];
/** The themes whose fonts are not measured, so that they set any script. */
const ANY_SCRIPT_THEMES = paintThemes.filter((themeName) => {
  return !/avandar|studio/u.test(themeName);
});

(
  [
    { name: "default", themeNames: paintThemes },
    { name: "changed", themeNames: paintThemes },
    { name: "sevenInOne", themeNames: paintThemes },
    { name: "mixed", themeNames: paintThemes },
    { name: "longWords", themeNames: paintThemes },
    { name: "minimum", themeNames: ANY_SCRIPT_THEMES },
    { name: "dense", themeNames: ANY_SCRIPT_THEMES },
  ] as const
).forEach(({ name, themeNames }) => {
  test(`no words run into words, lines or the edge: ${name}`, () => {
    themeNames.forEach((themeName) => {
      RESTING_FRAMES.forEach((frame) => {
        const input = SPINE_INPUTS[name];
        const markup = drawSpine({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
      });
    });
  });
});

/** Every chip with a number that is on its way or waits to be added. */
function _getChips(shot: SpineShot): Box[] {
  return ["data-spine-contribution", "data-spine-sum"].flatMap((name) => {
    const ink = getSpineInk({ ...shot, name });
    const ids = new Set(
      ink.map(({ data }) => {
        return data[name];
      }),
    );
    return [...ids].map((id) => {
      const box = getUnion(
        ink.filter(({ data }) => {
          return data[name] === id;
        }),
      );
      assert.ok(box);
      return box;
    });
  });
}

test("no number that moves touches another, a record or the words of a row", () => {
  const themes = ["classic", "avandar", "thickest-lines", "wildest-lines"];
  themes.forEach((themeName) => {
    (["default", "changed", "mixed", "longWords"] as const).forEach((name) => {
      const input = SPINE_INPUTS[name];
      const names = input.entities.flatMap(({ id, label }) => {
        return [id, label];
      });
      getQuarterFrames({ from: 33, to: 135 }).forEach((frame) => {
        const shot = { input, frame, themeName };
        const chips = _getChips(shot);
        const obstacles = [
          ...getSpineInk({ ...shot, name: "data-observation-row" }),
          ...getSpineWords(shot).filter(({ label, left }) => {
            return left > 460 && names.includes(label);
          }),
        ];
        const where = `${themeName} ${name} f${frame}`;
        chips.forEach((chip, index) => {
          const others = [...chips.slice(index + 1), ...obstacles];
          const struck = others.find((other) => {
            return isOverlapping(chip, other);
          });
          assert.equal(struck, undefined, where);
        });
      });
    });
  });
});

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    RESTING_FRAMES.forEach((frame) => {
      const markup = drawSpine({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the word for nothing recorded is as large as the sums and no louder than its row", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = drawSpine({ frame: 150, themeName });
    const { texts } = getDrawnStockPaintFromMarkup(markup);
    const contrasts = getWordContrastsFromMarkup({ markup, ground });
    const get = (label: string) => {
      const text = texts.filter((candidate) => {
        return candidate.label === label;
      });
      const words = contrasts.filter((candidate) => {
        return candidate.label === label && candidate.left > 600;
      });
      assert.equal(words.length, 1, `${themeName} ${label}`);
      return { size: text[text.length - 1].fontSize, ...words[0] };
    };
    const missing = get("No observation");
    const sum = get("5");
    assert.equal(missing.size, sum.size, themeName);
    assert.ok(Math.abs(missing.left - sum.left) < 2, themeName);
    const { contrast: ownName } = contrasts.find(({ label }) => {
      return label === "Site C";
    })!;
    assert.ok(missing.contrast <= ownName + 0.01, themeName);
    assert.ok(missing.contrast >= 4.5, themeName);
  });
});

test("the values stand in the part of the stage that both films come close to", () => {
  ["classic", "avandar"].forEach((themeName) => {
    const words = getSpineWords({ frame: 150, themeName });
    ["5", "4", "No observation"].forEach((label) => {
      const value = words.find((word) => {
        return word.label === label && word.left > 600;
      });
      assert.ok(value, `${themeName} ${label}`);
      assert.ok(value.left < 695 && value.right < 864, `${themeName} ${label}`);
      assert.ok(value.top > 105 && value.bottom < 405, `${themeName} ${label}`);
    });
  });
});

test("hidden records leave the same sums and no record behind", () => {
  [63, 96, 150].forEach((frame) => {
    const hidden = drawSpine({ frame, input: SPINE_INPUTS.recordsHidden });
    assert.doesNotMatch(hidden, /data-observation-row=/);
    const getNumbers = (input: SpineShot["input"]) => {
      return getPlacesFromWords(getSpineWords({ frame, input })).filter(
        ({ left }) => {
          return left > 280;
        },
      );
    };
    assert.deepEqual(
      getNumbers(SPINE_INPUTS.recordsHidden),
      getNumbers(SPINE_INPUTS.default),
      `f${frame}`,
    );
  });
});

test("labels follow the theme's type scale as far as they have room", () => {
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      drawSpine({ frame: 150, themeName }),
    );
    return ["Site A", "No observation", "Recorded items"].map((label) => {
      return texts.find((text) => {
        return text.label === label;
      })?.fontSize;
    });
  };
  assert.deepEqual(getSizes("classic"), [14, 18, 16]);
  getSizes("classic-type-40-spaced-0").forEach((size) => {
    assert.ok(size && size >= 18, `${size}`);
  });
});
