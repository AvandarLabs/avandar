import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  getDistance,
  getPaintedInkFromMarkup,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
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
        assert.ok(Math.abs(middle - Number(x) - 20) < 6, `${themeName} ${x}`);
      });
      row.slice(1).forEach(({ box }, index) => {
        const gap = box.left - row[index].box.right;
        assert.ok(gap >= 4, `${themeName}: ${gap} before ${parts[index + 1]}`);
      });
      assert.ok(row[0].box.left >= 40, themeName);
    });
  });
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
