import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getWordsFromMarkup,
  listWordClashes,
  type Word,
} from "./listWordClashes";
import { PICKER_INPUTS, pickerStage } from "./pickerStage";
import type { Input } from "../GroupedValuePicker.schema";

const { draw, paintThemes, timingThemes } = pickerStage;
type Shot = { input: Input; frame: number; themeName: string };

/** The painted box of each copy, by its record's ID. */
function _getCopies({ markup, input }: { markup: string; input: Input }) {
  const ink = getPaintedInkFromMarkup(markup);
  return input.observations.flatMap(({ id }, index) => {
    const box = getUnion(
      ink.filter(({ data }) => {
        return data["data-picker-copy-body"] === id;
      }),
    );
    return box ? [{ id, index, box }] : [];
  });
}

/** Every line of text against every other one, every mark and the stage. */
function _assertWordsClear(shot: Readonly<Shot>): void {
  const clashes = listWordClashes({
    markup: draw(shot),
    isMark: ({ data }) => {
      return data["data-frequency-token"] !== undefined;
    },
  });
  assert.deepEqual(clashes, [], `${shot.themeName} f${shot.frame}`);
}

/** The measured fonts have no letters for the words of the dense input. */
function _isDrawingEveryScript(themeName: string): boolean {
  const { data } = pickerStage.getTheme(themeName).semantic.text.graphic;
  return data.fontId === "arial";
}

test("no words run into words, marks or the edge in any theme", () => {
  (["default", "dense", "tie", "sixAlike", "sum"] as const).forEach((name) => {
    paintThemes
      .filter((themeName) => {
        return name !== "dense" || _isDrawingEveryScript(themeName);
      })
      .forEach((themeName) => {
        [33, 95, 150].forEach((frame) => {
          _assertWordsClear({ input: PICKER_INPUTS[name], frame, themeName });
        });
      });
  });
  Object.values(PICKER_INPUTS).forEach((input) => {
    [33, 46, 84, 93, 99, 106, 115, 150].forEach((frame) => {
      _assertWordsClear({ input, frame, themeName: "classic" });
    });
  });
});

test("groups, their frames and words stay in their bays under heavy lines", () => {
  paintThemes.forEach((themeName) => {
    (["default", "sixGroups", "tie"] as const).forEach((name) => {
      const input = PICKER_INPUTS[name];
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 150, input, themeName }),
      );
      const groups = [
        ...new Set(
          ink.flatMap(({ data }) => {
            return data["data-mode-group"] ?? [];
          }),
        ),
      ].map((value) => {
        return getUnion(
          ink.filter(({ data }) => {
            return data["data-mode-group"] === value;
          }),
        )!;
      });
      assert.ok(groups.length > 1);
      groups.forEach((group, index) => {
        assert.ok(group.bottom <= 600 && group.right <= 620, themeName);
        groups.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(group, other), `${themeName} ${name}`);
        });
      });
    });
  });
});

test("a moving copy never covers a word but the one it was lifted from", () => {
  const check = ({ input, frame, themeName }: Readonly<Shot>) => {
    const markup = draw({ frame, input, themeName });
    const words = getWordsFromMarkup(markup);
    const copies = _getCopies({ markup, input });
    copies.forEach(({ id, index, box }) => {
      const isOwnTile = ({ left, top }: Word) => {
        const tileLeft = 48 + index * 144;
        return top < 292 && left >= tileLeft && left < tileLeft + 144;
      };
      const isOnCopy = (word: Word) => {
        return copies.some(({ box: card }) => {
          return (
            word.left >= card.left &&
            word.top >= card.top - 1 &&
            word.left <= card.right &&
            word.top <= card.bottom
          );
        });
      };
      words.forEach((word) => {
        assert.ok(
          !isOverlapping(box, word) || isOwnTile(word) || isOnCopy(word),
          `${themeName} f${frame} ${id} over ${word.label}`,
        );
      });
    });
  };
  const inputs = [
    PICKER_INPUTS.default,
    PICKER_INPUTS.tie,
    PICKER_INPUTS.sixGroups,
    PICKER_INPUTS.threeAndThree,
  ];
  getQuarterFrames({ from: 56, to: 90 }).forEach((frame) => {
    inputs.forEach((input) => {
      check({ input, frame, themeName: "classic" });
    });
  });
  timingThemes.forEach((themeName) => {
    [58.5, 64, 69.25, 75.5, 78, 80.25, 82.75, 84].forEach((frame) => {
      inputs.forEach((input) => {
        check({ input, frame, themeName });
      });
    });
  });
});

test("copies keep apart and never turn back under any theme", () => {
  const inputs = [
    PICKER_INPUTS.default,
    PICKER_INPUTS.threeAndThree,
    PICKER_INPUTS.sixGroups,
  ];
  timingThemes.forEach((themeName) => {
    inputs.forEach((input) => {
      const frames = getQuarterFrames({ from: 56, to: 84 }).map((frame) => {
        return _getCopies({ markup: draw({ frame, input, themeName }), input });
      });
      frames.forEach((copies, step) => {
        const where = `${themeName} f${56 + step / 4}`;
        copies.forEach(({ box, id }, index) => {
          copies.slice(index + 1).forEach((other) => {
            assert.ok(!isOverlapping(box, other.box), `${where} ${id}`);
          });
          const [before, last] = [
            frames[step - 1]?.[index].box,
            frames.at(-1)!,
          ];
          if (before) {
            const end = last[index].box.left;
            assert.ok(
              Math.abs(end - box.left) <= Math.abs(end - before.left) + 1e-6,
              `${where} ${id} turns back`,
            );
          }
        });
      });
    });
  });
});

test("labels follow the theme's type scale as far as they have room", () => {
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      draw({ frame: 150, input: PICKER_INPUTS.default, themeName }),
    );
    const getSize = (label: string) => {
      return texts.find(propEq("label", label))?.fontSize;
    };
    return ["Fictional Site A", "Missing", "2 observations", "Unit:"].map(
      getSize,
    );
  };
  assert.deepEqual(getSizes("classic"), [18, 12, 14, 14]);
  getSizes("classic-type-20-spaced-0").forEach((size) => {
    assert.ok(size && size > 14, `${size}`);
  });
});
