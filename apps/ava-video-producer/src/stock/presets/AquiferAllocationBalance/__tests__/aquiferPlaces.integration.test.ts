import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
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
  AQUIFER_INPUT_NAMES,
  AQUIFER_INPUTS,
  aquiferStage,
  drawAquifer,
  getMarkedInk,
  getPaintThemesForInput,
} from "./aquiferStage";

const { getTheme, paintThemes } = aquiferStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

test("everything painted is on the stage", () => {
  AQUIFER_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      [40, 130].forEach((frame) => {
        const input = AQUIFER_INPUTS[name];
        const markup = drawAquifer({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("the planner has two arms and reaches past nothing but the control", () => {
  const { default: usual, zeroApproval } = AQUIFER_INPUTS;
  [usual, zeroApproval].forEach((input) => {
    getQuarterFrames({ from: 26, to: 48 }).forEach((frame) => {
      const markup = drawAquifer({ frame, input });
      const [planner, ...others] = getPeopleFromMarkup(markup);
      assert.equal(others.length, 0);
      const { clear, apart } = getArmCounts(planner);
      assert.deepEqual({ clear, apart }, { clear: 2, apart: 2 }, `f${frame}`);
      const words = getWordsFromMarkup(markup);
      getMarkedInk({ markup, name: "data-planner-arm" }).forEach((arm) => {
        words.forEach((word) => {
          assert.ok(!isOverlapping(arm, word), `f${frame} ${word.label}`);
        });
      });
    });
  });
});

test("the start line and the pointers stay clear of the numbers", () => {
  AQUIFER_INPUT_NAMES.forEach((name) => {
    const input = AQUIFER_INPUTS[name];
    getPaintThemesForInput(name).forEach((themeName) => {
      const markup = drawAquifer({ frame: 130, input, themeName });
      const marks = ["data-start-line", "data-level-pointer"].flatMap(
        (mark) => {
          return getMarkedInk({ markup, name: mark });
        },
      );
      assert.ok(marks.length >= 3, `${themeName} ${name}`);
      marks.forEach((mark) => {
        getWordsFromMarkup(markup).forEach((word) => {
          assert.ok(!isOverlapping(mark, word), `${themeName} ${word.label}`);
        });
      });
    });
  });
});

test("the start line and the end level can be told apart", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawAquifer({ frame: 130, themeName });
    const [start, level] = ["data-start-line", "data-water-line"].map(
      (name) => {
        return getUnion(getMarkedInk({ markup, name }))!;
      },
    );
    assert.ok(level.top - start.bottom > 0.5, themeName);
    const pointers = getMarkedInk({ markup, name: "data-level-pointer" });
    const last = pointers.reduce((first, second) => {
      return first.left > second.left ? first : second;
    });
    assert.ok(start.right < last.left, `${themeName} crosses the pointer`);
  });
});

test("each amount stands at its own port", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawAquifer({ frame: 130, themeName });
    const words = getWordsFromMarkup(markup);
    (
      [
        ["recharge", "+120"],
        ["approved", "-150"],
        ["natural", "-30"],
      ] as const
    ).forEach(([value, amount]) => {
      const line = getUnion(
        getMarkedInk({ markup, name: "data-flow", value }),
      )!;
      const word = words.find(({ label }) => {
        return label === amount;
      })!;
      assert.ok(getDistance(line, word) < 30, `${themeName} ${amount}`);
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "largest", "zeroApproval"] as const).forEach((name) => {
      [20, 50, 100, 130].forEach((frame) => {
        const input = AQUIFER_INPUTS[name];
        const markup = drawAquifer({ frame, themeName, input });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("the refused share and the start line step back", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = drawAquifer({ frame: 130, themeName });
    const contrasts = getWordContrastsFromMarkup({ markup, ground });
    const read = (label: string) => {
      return contrasts.find(propEq("label", label))!.contrast;
    };
    assert.ok(read("50") <= read("150"), `${themeName} refused share`);
    if (themeName === "classic") {
      assert.ok(read("50") < read("150"), "the refused share steps back");
    }
    const [start, level] = ["data-start-line", "data-water-line"].map(
      (name) => {
        const [{ color, opacity }] = getMarkedInk({ markup, name });
        return getPaintedContrast({ fill: color, opacity, ground });
      },
    );
    if (!themeName.startsWith("clear")) {
      assert.ok(start <= level, `${themeName} ${start} ${level}`);
    }
    assert.ok(start > 2, `${themeName} start line ${start}`);
  });
});
