import assert from "node:assert/strict";
import test from "node:test";
import {
  getMarkedBox,
  getMarkedInk,
} from "../../ComponentMaterialReturn/__tests__/materialStage";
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
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  drawRevenue,
  FULL_WIDTH,
  listFilledParts,
  listShownAmounts,
  listTexts,
  REVENUE_INPUTS,
  revenueStage,
} from "./revenueStage";
import type { Input } from "../TermLimitedRevenueShare.schema";

const { getTheme, paintThemes } = revenueStage;
const {
  default: usual,
  stacked,
  changed,
  dense,
  denseStacked,
} = REVENUE_INPUTS;
const { tinyRate, nothingStays } = REVENUE_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
const LAYOUTS = ["side-by-side", "stacked"] as const;

/** An input with every authored text at its longest, in one character. */
function _makeLongest(letter: string): Input {
  const { copy, periods, arrangement, money } = usual;
  return {
    ...usual,
    periods: periods.map((period) => {
      return { ...period, label: letter.repeat(24) };
    }),
    arrangement: {
      ...arrangement,
      label: letter.repeat(30),
      termBoundaryLabel: letter.repeat(30),
    },
    money: { ...money, unitLabel: letter.repeat(18) },
    copy: Object.fromEntries(
      Object.keys(copy).map((name) => {
        return [name, letter.repeat(name === "example" ? 60 : 28)];
      }),
    ) as Input["copy"],
  };
}

function _listClashes(markup: string): string[] {
  return listWordClashes({
    markup,
    isMark: ({ data }) => {
      return data["data-term-sign"] !== undefined;
    },
  });
}

test("no word runs into a word, a line, the sign or the edge", () => {
  paintThemes.forEach((themeName) => {
    [usual, stacked, dense, denseStacked].forEach((input, index) => {
      [84, 150].forEach((frame) => {
        assert.deepEqual(
          _listClashes(drawRevenue({ frame, input, themeName })),
          [],
          `${themeName} input ${index} f${frame}`,
        );
      });
    });
  });
});

test("the longest words of every field stay apart, whatever they are", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      ["W", "@", "m"].forEach((letter) => {
        LAYOUTS.forEach((arrangementLayout) => {
          const input = { ..._makeLongest(letter), arrangementLayout };
          const markup = drawRevenue({ frame: 150, input, themeName });
          assert.deepEqual(_listClashes(markup), [], themeName + letter);
        });
      });
    },
  );
});

test("the sign stands over the part it ends, and touches nothing", () => {
  paintThemes.forEach((themeName) => {
    Object.values(REVENUE_INPUTS).forEach((input, inputIndex) => {
      if (themeName !== "classic" && inputIndex > 1) {
        return;
      }
      [53, 66, 70, 150].forEach((frame) => {
        const markup = drawRevenue({ frame, input, themeName });
        const ink = getPaintedInkFromMarkup(markup);
        const where = `${themeName} input ${inputIndex} f${frame}`;
        const sign = getMarkedBox({ markup, name: "data-term-sign" });
        assert.ok(sign, where);
        const shared = listFilledParts({
          frame,
          input,
          themeName,
          index: 0,
        }).find(({ portion }) => {
          return portion === 1;
        })!;
        const middle = (shared.left + shared.right) / 2;
        const center = (sign.left + sign.right) / 2;
        assert.ok(Math.abs(center - middle) < 2, where);
        assert.ok(sign.bottom < shared.top, where);
        assert.ok(shared.top - sign.bottom < 12, where);
        const others = [
          ...getWordsFromMarkup(markup),
          ...getMarkedInk({ ink, name: "data-period" }),
        ];
        others.forEach((other) => {
          assert.ok(!isOverlapping(sign, other), where);
        });
      });
    });
  });
});

test("each bar has its own zero and maximum under it", () => {
  LAYOUTS.forEach((arrangementLayout) => {
    paintThemes.forEach((themeName) => {
      const input = { ...usual, arrangementLayout };
      const markup = drawRevenue({ frame: 150, input, themeName });
      const words = getWordsFromMarkup(markup);
      input.periods.forEach(({ id }) => {
        const bar = getMarkedBox({ markup, name: "data-bar", value: id })!;
        const under = words.filter(({ label, top, left, right }) => {
          return (
            ["0", "100"].includes(label) &&
            top > bar.bottom &&
            top < bar.bottom + 40 &&
            left > bar.left - 12 &&
            right < bar.right + 12
          );
        });
        assert.deepEqual(
          under.map(({ label }) => {
            return label;
          }),
          ["0", "100"],
          `${themeName} ${arrangementLayout}`,
        );
      });
    });
  });
});

test("a zero is written like every other amount, and has no mark", () => {
  paintThemes.forEach((themeName) => {
    [usual, stacked].forEach((input) => {
      const shot = { frame: 150, input, themeName };
      const [first, second] = [0, 1].map((index) => {
        return listShownAmounts({ ...shot, index });
      });
      assert.equal(second[1].text, "0.00");
      [first, second].forEach((amounts) => {
        const [{ y }] = amounts;
        amounts.forEach((amount) => {
          const { size, fill, opacity } = first[0];
          assert.deepEqual(amount, {
            text: amount.text,
            y,
            size,
            fill,
            opacity,
          });
        });
      });
      const parts = listFilledParts({ ...shot, index: 1 });
      assert.deepEqual(
        parts.map(({ portion }) => {
          return portion;
        }),
        [0, 2],
      );
    });
  });
});

test("an amount of one in ten thousand is drawn as thin as it is", () => {
  const shot = { frame: 150, input: tinyRate, index: 0 };
  const [, shared] = listFilledParts(shot);
  assert.equal(shared.portion, 1);
  assert.ok(Math.abs(shared.right - shared.left - FULL_WIDTH / 1e4) < 1e-6);
  assert.equal(listShownAmounts(shot)[1].text, "0.01");
  const nothing = { ...shot, input: nothingStays };
  assert.equal(listFilledParts(nothing).length, 2);
  assert.equal(listShownAmounts(nothing)[2].text, "0.00");
});

test("without amounts the scales, the legend and the sign stay", () => {
  const shown = listTexts({ frame: 150, input: changed });
  const { copy, arrangement, money } = usual;
  [
    ...Object.values(copy),
    arrangement.label,
    arrangement.termBoundaryLabel,
    money.unitLabel,
    "0",
    "100",
  ].forEach((text) => {
    const isShown = shown.some(({ label, opacity }) => {
      return label === text && opacity === 1;
    });
    assert.ok(isShown, text);
  });
  const amounts = shown.filter(({ label }) => {
    return /^\d+\.\d\d$/u.test(label);
  });
  assert.deepEqual(amounts, []);
});

test("everything painted is on the stage", () => {
  paintThemes.forEach((themeName) => {
    [usual, stacked].forEach((input) => {
      const markup = drawRevenue({ frame: 150, input, themeName });
      getPaintedInkFromMarkup(markup).forEach((box) => {
        assert.ok(isInside(box, STAGE), themeName);
      });
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [usual, stacked].forEach((input) => {
      const markup = drawRevenue({ frame: 150, input, themeName });
      assert.deepEqual(listFaintWords({ markup, ground }), [], themeName);
    });
  });
});

test("words keep the size of the theme where they have room", () => {
  [usual, stacked].forEach((input) => {
    const markup = drawRevenue({ frame: 150, input });
    const sizes = [...markup.matchAll(/font-size="([^"]+)"/g)].map(
      ([, size]) => {
        return Number(size);
      },
    );
    assert.equal(Math.min(...sizes), 12);
    assert.equal(Math.max(...sizes), 18);
    // Two names, the unit, the receipts and the words of the sign.
    const usualSizes = sizes.filter((size) => {
      return size === 14;
    });
    assert.ok(usualSizes.length === 5, String(usualSizes.length));
  });
});

test("the handle of the sign is as heavy as the lines of the theme", () => {
  const [usualLine, thickLine] = ["classic", "thickest-lines"].map(
    (themeName) => {
      const markup = drawRevenue({ frame: 150, themeName });
      const [, handle] = markup.split("data-term-turn");
      return Number(/stroke-width="([^"]+)"/.exec(handle)?.[1]);
    },
  );
  assert.ok(thickLine > usualLine, `${thickLine} ${usualLine}`);
});
