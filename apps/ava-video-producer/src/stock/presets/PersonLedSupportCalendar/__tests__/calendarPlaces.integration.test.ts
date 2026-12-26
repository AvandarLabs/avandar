import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { CALENDAR_INPUTS, calendarStage } from "./calendarStage";
import { listQuarters, readCalendar, type Shot } from "./readCalendar";

const { draw, getTheme, paintThemes, timingThemes } = calendarStage;
const MOVING = listQuarters(12, 142);

function _assertClearWay(shot: Readonly<Shot>): void {
  const { markup, visit, face, taken, arms } = readCalendar(shot);
  const where = `${shot.themeName ?? "classic"} f${shot.frame}`;
  taken.forEach((card) => {
    assert.ok(!isOverlapping(visit, card), `${where} the visit on a card`);
    [...arms.participant, ...arms.worker].forEach((arm) => {
      assert.ok(!isOverlapping(arm, card), `${where} an arm on a card`);
    });
  });
  // The visit's own face covers what is painted before it, so that the lines
  // of the calendar behind it never reach its name.
  assert.ok(isInside(visit, face), where);
  const faceStart = markup.lastIndexOf("data-card-face");
  const covered = markup
    .slice(0, faceStart)
    .replace(/<rect data-(?:planner-cell|proposal-ghost)=[^>]*><\/rect>/g, "");
  const shown = markup.slice(faceStart);
  assert.deepEqual(listWordClashes({ markup: covered + shown }), [], where);
}

(
  [
    "default",
    "dense",
    "changed",
    "afternoonGhost",
    "farCorner",
    "climbing",
  ] as const
).forEach((name) => {
  test(`visit, hands and arms pass every card and word: ${name}`, () => {
    MOVING.forEach((frame) => {
      _assertClearWay({ input: CALENDAR_INPUTS[name], frame });
    });
  });
});

test("visit, hands and arms pass every card and word at any tempo", () => {
  timingThemes.forEach((themeName) => {
    listQuarters(12, 142).forEach((frame, index) => {
      if (index % 5 === 0) {
        const input = CALENDAR_INPUTS.farCorner;
        _assertClearWay({ input, frame, themeName });
      }
    });
  });
});

(["default", "minimum", "dense", "farCorner"] as const).forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [14, 45, 76, 120, 165].forEach((frame) => {
        const input = CALENDAR_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 45, 76, 150, 165].forEach((frame) => {
      const input = CALENDAR_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the first proposal's outline is never stronger than the visit's", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const input = CALENDAR_INPUTS.default;
    const ink = getPaintedInkFromMarkup(draw({ frame: 90, input, themeName }));
    const getStrongest = (
      isMarked: (data: Record<string, string>) => boolean,
    ) => {
      const contrasts = ink.flatMap(({ data, color, opacity }) => {
        return isMarked(data)
          ? [getPaintedContrast({ fill: color, opacity, ground })]
          : [];
      });
      assert.ok(contrasts.length > 0, themeName);
      return Math.max(...contrasts);
    };
    const ghost = getStrongest((data) => {
      return data["data-proposal-ghost"] !== undefined;
    });
    const visit = getStrongest((data) => {
      return data["data-booking"] === "visit";
    });
    assert.ok(ghost < visit, `${themeName} ${ghost} ${visit}`);
  });
});
