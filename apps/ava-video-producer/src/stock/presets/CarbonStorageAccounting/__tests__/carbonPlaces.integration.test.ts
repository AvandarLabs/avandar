import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  CARBON_INPUT_NAMES,
  CARBON_INPUTS,
  carbonStage,
  drawCarbon,
  getMarkedBox,
  getMarkedInk,
} from "./carbonStage";

const { getTheme, paintThemes } = carbonStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

const HAND_DRAWN = /<path d="(M[^"a-zHVZ]*)"([^>]*)><\/path>/g;

/**
 * A frame for `listStruckWords`, which reads one stroke per path and gives it
 * round ends. Every stroke of a hand-drawn line becomes its own path. Pipes
 * are left out: their flat ends would count half their width too much, and
 * they keep within 1.5 units of the smooth pipes, which are looked at.
 */
function _getMarkupWithSingleStrokes(markup: string): string {
  return markup.replaceAll(HAND_DRAWN, (_path, d: string, paint: string) => {
    const width = Number(paint.match(/stroke-width="([^"]*)"/)?.[1] ?? 1);
    return width > 5
      ? ""
      : d
          .split(/(?=M)/)
          .map((stroke) => {
            return `<path d="${stroke.trim()}"${paint}></path>`;
          })
          .join("");
  });
}

/** Wide shapes that no words may stand on. */
function _isObstacle({ data }: Ink): boolean {
  return [
    "data-retained-ribbon",
    "data-released-ribbon",
    "data-inlet",
    "data-tower",
    "data-storage-vessel",
    "data-operation-ribbon",
  ].some((name) => {
    return data[name] !== undefined;
  });
}

CARBON_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, pipes or lines: ${name}`, () => {
    const input = CARBON_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [20, 85, 119].forEach((frame) => {
        const drawn = drawCarbon({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        const markup = getMarkupWithoutHandDrawnLines(drawn);
        assert.deepEqual(
          listWordClashes({ markup, isMark: _isObstacle }),
          [],
          where,
        );
        const lines = _getMarkupWithSingleStrokes(drawn);
        assert.deepEqual(listStruckWords(lines), [], where);
      });
    });
  });
});

test("everything painted is on the stage", () => {
  (["default", "dense", "changed"] as const).forEach((name) => {
    const input = CARBON_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [54, 119].forEach((frame) => {
        const markup = drawCarbon({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("the arm reaches the wheel without crossing a pipe or the tower", () => {
  paintThemes.forEach((themeName) => {
    getQuarterFrames({ from: 34, to: 62 }).forEach((frame, index) => {
      if (themeName !== "classic" && index % 8 !== 0) {
        return;
      }
      const markup = drawCarbon({ frame, themeName });
      const arm = [
        ...getMarkedInk({ markup, name: "data-operator-arm" }),
        ...getMarkedInk({ markup, name: "data-operator-hand" }),
      ];
      assert.ok(arm.length > 1);
      const obstacles = [
        "data-inlet",
        "data-tower",
        "data-valve-gate",
        "data-retained-ribbon",
        "data-released-ribbon",
      ].flatMap((name) => {
        return getMarkedInk({ markup, name });
      });
      assert.ok(obstacles.length > 1);
      const isStruck = arm.some((part) => {
        return obstacles.some((other) => {
          return isOverlapping(part, other);
        });
      });
      assert.ok(!isStruck, `${themeName} f${frame}`);
    });
  });
});

test("the fill stays inside the vessel in both views", () => {
  (["cutaway", "above-ground-vessel"] as const).forEach((view) => {
    paintThemes.forEach((themeName) => {
      [82, 91].forEach((frame) => {
        const markup = drawCarbon({
          frame,
          themeName,
          input: { ...CARBON_INPUTS.default, view },
        });
        const vessel = getMarkedBox({ markup, name: "data-storage-vessel" });
        const fill = getMarkedBox({ markup, name: "data-vessel-fill" });
        const where = `${themeName} ${view} f${frame}`;
        assert.ok(vessel && fill && isInside(fill, vessel), where);
      });
    });
  });
});

test("physical amounts stand in their unit and accounts in theirs", () => {
  const labels = getWordsFromMarkup(drawCarbon({ frame: 150 }));
  const count = (text: string) => {
    return labels.filter(({ label }) => {
      return label === text;
    }).length;
  };
  const { copy } = CARBON_INPUTS.default;
  assert.equal(count(copy.massUnit), 3);
  assert.equal(count(copy.accountingUnit), 4);
  assert.equal(count(copy.retained), 2);
  assert.equal(count(copy.operations), 2);
  const [first, second] = labels
    .filter(({ label }) => {
      return label === copy.retained;
    })
    .map(({ left }) => {
      return left;
    });
  assert.ok(first < 500 && second > 500);
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      [20, 80, 91, 103, 119].forEach((frame) => {
        const markup = drawCarbon({
          frame,
          themeName,
          input: CARBON_INPUTS[name],
        });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});
