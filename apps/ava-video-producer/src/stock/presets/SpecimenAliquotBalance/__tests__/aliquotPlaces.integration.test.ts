import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  getDistance,
  getPaintedInkFromMarkup,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { DEFAULT_INPUT } from "../SpecimenAliquotBalance.fixtures";
import {
  ALIQUOT_INPUTS,
  aliquotStage,
  getLettersFromMarkup,
  PAINT_THEMES,
} from "./aliquotStage";
import type { Input } from "../SpecimenAliquotBalance.schema";

const { draw } = aliquotStage;

test("the equation stands under its tubes in their order once all is settled", () => {
  const EXPECTED: Array<[string, number, string[]]> = [
    ["default", 84, ["6 =", "1", "+", "2", "+", "3"]],
    ["noRemainder", 84, ["6 =", "0", "+", "2", "+", "4"]],
    ["oneChild", 58, ["12 =", "0", "+", "12"]],
    [
      "fourChildren",
      101,
      ["12 =", "1", "+", "1", "+", "2", "+", "3", "+", "5"],
    ],
  ];
  EXPECTED.forEach(([name, lastSettled, parts]) => {
    const input = ALIQUOT_INPUTS[name];
    PAINT_THEMES.forEach((themeName) => {
      const before = draw({ frame: lastSettled, input, themeName });
      assert.ok(!before.includes("data-equation"), themeName);
      const first = draw({ frame: lastSettled + 1, input, themeName });
      assert.ok(first.includes("data-equation"), themeName);
      const markup = draw({ frame: 110, input, themeName });
      const equation = parts.join(" ");
      assert.ok(markup.includes(`aria-label="${equation}"`), equation);
      const opacity = markup.match(
        /<g [^>]*data-equation=[^>]*opacity="([^"]*)"/,
      );
      assert.equal(Number(opacity?.[1]), 1, themeName);
      const row = getLettersFromMarkup(markup).slice(-parts.length);
      assert.deepEqual(row.map(prop("text")), parts);
      const tubes = [
        ...markup.matchAll(/<rect data-liquid-id=[^>]* x="([^"]*)"/g),
      ];
      tubes.forEach(([, x], index) => {
        const { box } = row[1 + index * 2];
        const middle = (box.left + box.right) / 2;
        // The theme's space after the last letter moves a figure to the left.
        const allowed = themeName.startsWith("loosest") ? 16 : 6;
        assert.ok(
          Math.abs(middle - Number(x) - 20) < allowed,
          `${themeName} ${x}: ${middle}`,
        );
      });
      row.slice(1).forEach(({ box }, index) => {
        const gap = box.left - row[index].box.right;
        assert.ok(gap >= 4, `${themeName}: ${gap} before ${parts[index + 1]}`);
      });
      assert.ok(row[0].box.left >= 40, themeName);
    });
  });
});

test("the total stays inside the frame at every quarter frame it shows", () => {
  const input = ALIQUOT_INPUTS.oneChild;
  PAINT_THEMES.forEach((themeName) => {
    [59, 60.25, 62.5, 66.75, 110, 150.25].forEach((frame) => {
      getLettersFromMarkup(draw({ frame, input, themeName })).forEach(
        ({ text, box }) => {
          assert.ok(
            box.left >= 24 && box.right <= 936,
            `${themeName} f${frame} ${text}: ${box.left} to ${box.right}`,
          );
        },
      );
    });
  });
});

test("every label follows the theme's type scale as far as it has room", () => {
  const getSizes = (themeName: string): number[] => {
    const markup = draw({ frame: 110, input: DEFAULT_INPUT, themeName });
    const sizes = [...markup.matchAll(/font-size="([^"]*)"/g)].map(
      ([, size]) => {
        return Number(size);
      },
    );
    return [...new Set(sizes)].sort((one, other) => {
      return one - other;
    });
  };
  assert.deepEqual(getSizes("classic"), [12, 14, 16, 18, 20]);
  assert.deepEqual(getSizes("every-step-at-12"), [12]);
  assert.deepEqual(getSizes("every-step-at-20").slice(-1), [20]);
  assert.ok(getSizes("every-step-at-20")[0] > 12);
});

test("no text runs into another text or a line in any theme", () => {
  const check = ({
    input,
    themeName,
    frame,
  }: Readonly<{ input: Input; themeName: string; frame: number }>) => {
    const markup = draw({ frame, input, themeName });
    const letters = getLettersFromMarkup(markup);
    letters.forEach(({ text, box }, index) => {
      const where = `${themeName} f${frame} ${text}`;
      assert.ok(box.left >= 0 && box.right <= 960, where);
      assert.ok(box.top >= 0 && box.bottom <= 600, where);
      letters.slice(index + 1).forEach((other) => {
        assert.ok(
          getDistance(box, other.box) >= 3,
          `${where} / ${other.text}: ${JSON.stringify([box, other.box])}`,
        );
      });
      getPaintedInkFromMarkup(markup).forEach((ink) => {
        assert.ok(!isOverlapping(box, ink), `${where}: ${JSON.stringify(ink)}`);
      });
    });
  };
  Object.values(ALIQUOT_INPUTS).forEach((input) => {
    Array.from({ length: 30 }, (_, index) => {
      check({ input, themeName: "classic", frame: 21 + index * 3 });
    });
    PAINT_THEMES.forEach((themeName) => {
      [47, 84, 110].forEach((frame) => {
        check({ input, themeName, frame });
      });
    });
  });
});
