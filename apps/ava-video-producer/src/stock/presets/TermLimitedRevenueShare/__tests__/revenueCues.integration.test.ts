import assert from "node:assert/strict";
import test from "node:test";
import { getMarkedInk } from "../../ComponentMaterialReturn/__tests__/materialStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawRevenue,
  FULL_WIDTH,
  getExpectedAmounts,
  getTextOpacity,
  listFilledParts,
  listShownAmounts,
  listTexts,
  REVENUE_INPUTS,
  revenueStage,
} from "./revenueStage";
import type { Shot } from "./revenueStage";

const { timingThemes } = revenueStage;
const { default: usual, stacked, higherRate, nothingStays } = REVENUE_INPUTS;
/** An opacity from which a word or a mark counts as fully readable. */
const READABLE = 0.9;
/** The frames each period is filled on, and its amounts can be read by. */
const FILLS = [
  { from: 12, to: 52 },
  { from: 85, to: 122 },
];

/** How strongly a frame paints a mark, 0 where it is not painted. */
function _getMarkOpacity({
  name,
  ...shot
}: Readonly<Shot & Readonly<{ name: string }>>): number {
  const ink = getPaintedInkFromMarkup(drawRevenue(shot));
  return Math.max(
    0,
    ...getMarkedInk({ ink, name }).map(({ opacity }) => {
      return opacity;
    }),
  );
}

/** How far the handle of the sign has turned, in degrees. */
function _getTurn(shot: Readonly<Shot>): number {
  const turn = /data-term-turn="true"[^>]*rotate\(([^ )]*)/.exec(
    drawRevenue(shot),
  );
  assert.ok(turn);
  return Number(turn[1]);
}

/** How wide the filled part of a period is. */
function _getFilledWidth(
  shot: Readonly<Shot & Readonly<{ index: number }>>,
): number {
  return listFilledParts(shot).reduce((sum, { left, right }) => {
    return sum + right - left;
  }, 0);
}

test("the opening has two empty bars on one scale, and nothing else", () => {
  [usual, stacked].forEach((input) => {
    [0, 11.75].forEach((frame) => {
      [0, 1].forEach((index) => {
        assert.deepEqual(listFilledParts({ frame, input, index }), []);
        assert.deepEqual(listShownAmounts({ frame, input, index }), []);
      });
      const labels = listTexts({ frame, input }).map(({ label }) => {
        return label;
      });
      const count = (text: string): number => {
        return labels.filter((label) => {
          return label === text;
        }).length;
      };
      assert.deepEqual([count("0"), count("100")], [2, 2]);
      assert.equal(count(usual.money.unitLabel), 1);
      assert.equal(count(usual.arrangement.termBoundaryLabel), 0);
    });
  });
});

test("a bar is filled from its own zero without a hole", () => {
  timingThemes.forEach((themeName) => {
    const isClassic = themeName === "classic";
    (isClassic ? [usual, stacked, higherRate] : [usual]).forEach((input) => {
      FILLS.forEach(({ from, to }, index) => {
        const zero =
          input.arrangementLayout === "stacked" ? 80 : 80 + index * 460;
        const amounts = getExpectedAmounts({ input, index });
        const frames = isClassic
          ? getQuarterFrames({ from, to })
          : [from + 1, from + 9, from + 18, to];
        const widths = frames.map((frame) => {
          const parts = listFilledParts({ frame, input, index, themeName });
          const where = `${themeName} period ${index} f${frame}`;
          const end = parts.reduce((left, part) => {
            assert.ok(Math.abs(part.left - left) < 1e-6, where);
            return part.right;
          }, zero);
          // Every part but the last one has its final width already.
          parts.slice(0, -1).forEach(({ left, right, portion }) => {
            const share = amounts[portion] / usual.periods[0].receiptsMinor;
            const width = right - left;
            assert.ok(Math.abs(width - share * FULL_WIDTH) < 1e-6, where);
          });
          return end - zero;
        });
        widths.slice(1).forEach((width, step) => {
          assert.ok(width >= widths[step], `${themeName} f${frames[step]}`);
        });
        assert.ok(Math.abs(widths.at(-1)! - FULL_WIDTH) < 1);
      });
    });
  });
});

test("the second bar waits until the agreement has ended", () => {
  timingThemes.forEach((themeName) => {
    const shot = { themeName, index: 1 };
    assert.deepEqual(listFilledParts({ frame: 85, ...shot }), [], themeName);
    assert.deepEqual(listShownAmounts({ frame: 85, ...shot }), [], themeName);
    assert.ok(_getFilledWidth({ frame: 86, ...shot }) > 0, themeName);
  });
});

test("amounts are written when their bar is full, and can be read on time", () => {
  timingThemes.forEach((themeName) => {
    FILLS.forEach(({ from, to }, index) => {
      const expected = getExpectedAmounts({ input: usual, index }).map(
        (amount) => {
          return (amount / 100).toFixed(2);
        },
      );
      const read = (frame: number) => {
        return listShownAmounts({ frame, themeName, index });
      };
      [from + 6, from + 20, to - 5, to - 2].forEach((frame) => {
        if (read(frame).length > 0) {
          const width = _getFilledWidth({ frame, themeName, index });
          assert.ok(width >= FULL_WIDTH - 1e-6, `${themeName} f${frame}`);
        }
      });
      [to, 150].forEach((frame) => {
        const shown = read(frame);
        assert.deepEqual(
          shown.map(({ text }) => {
            return text;
          }),
          expected,
          themeName,
        );
        const isReadable = shown.every(({ opacity }) => {
          return opacity >= READABLE;
        });
        assert.ok(isReadable, `${themeName} f${frame}`);
      });
    });
  });
});

test("the sign comes after the first bar, turns once, and is then named", () => {
  timingThemes.forEach((themeName) => {
    const name = "data-term-sign";
    const text = usual.arrangement.termBoundaryLabel;
    const sign = (frame: number): number => {
      return _getMarkOpacity({ frame, themeName, name });
    };
    assert.equal(sign(52.75), 0, themeName);
    assert.ok(sign(53) > 0, themeName);
    assert.ok(sign(58) >= READABLE, themeName);
    const turns = getQuarterFrames({ from: 58, to: 78 }).map((frame) => {
      return _getTurn({ frame, themeName });
    });
    assert.equal(turns[0], 0, themeName);
    assert.equal(turns.at(-1), 90, themeName);
    turns.slice(1).forEach((turn, step) => {
      assert.ok(turn >= turns[step], themeName);
    });
    getQuarterFrames({ from: 53, to: 84 }).forEach((frame) => {
      if (getTextOpacity({ frame, themeName, text }) > 0) {
        assert.equal(
          _getTurn({ frame, themeName }),
          90,
          `${themeName} ${frame}`,
        );
      }
    });
    [84, 95, 150].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      assert.ok(getTextOpacity({ frame, themeName, text }) >= READABLE, where);
      assert.match(
        drawRevenue({ frame, themeName }),
        /data-outlet="distribution"[^>]*data-closed="true"/,
      );
    });
  });
});

test("both bars end complete, with the same first part", () => {
  Object.values(REVENUE_INPUTS).forEach((input) => {
    [123, 150, 167].forEach((frame) => {
      const [first, second] = [0, 1].map((index) => {
        const parts = listFilledParts({ frame, input, index });
        const width = parts.at(-1)!.right - parts[0].left;
        assert.ok(Math.abs(width - FULL_WIDTH) < 1);
        const operating = parts.find(({ portion }) => {
          return portion === 0;
        });
        return operating ? operating.right - operating.left : 0;
      });
      assert.ok(Math.abs(first - second) < 1e-6);
    });
  });
});

test("the shared part of the first period belongs to the kept part later", () => {
  [usual, higherRate, nothingStays].forEach((input) => {
    const [first, second] = [0, 1].map((index) => {
      return listFilledParts({ frame: 150, input, index }).map(
        ({ portion, left, right }) => {
          return [portion, Math.round(right - left)];
        },
      );
    });
    const { rateBasisPoints } = input.arrangement;
    const shared = Math.round((rateBasisPoints / 1e4) * FULL_WIDTH);
    assert.deepEqual(first[1], [1, shared]);
    assert.deepEqual(second, [
      [0, 204],
      [2, 136],
    ]);
  });
});

test("everything stands still from f123 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    const settled = drawRevenue({ frame: 123, themeName });
    [124.25, 137, 150].forEach((frame) => {
      const now = drawRevenue({ frame, themeName });
      assert.ok(now === settled, `${themeName} f${frame}`);
    });
  });
});

test("a bar takes the time the theme gives it", () => {
  const [slow, fast] = ["slow", "fast"].map((name) => {
    const themeName = timingThemes.find((theme) => {
      return theme.includes(name);
    });
    assert.ok(themeName, name);
    return _getFilledWidth({ frame: 26, themeName, index: 0 });
  });
  assert.ok(fast > slow + 5, `${fast} ${slow}`);
});
