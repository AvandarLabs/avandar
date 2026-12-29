import assert from "node:assert/strict";
import test from "node:test";
import { CALENDAR_INPUTS, calendarStage } from "./calendarStage";
import { getReach, readCalendar, readHands, type Shot } from "./readCalendar";

/**
 * The stretches in which a hand has nothing in it, who moves then, and the
 * furthest it may get in one frame. A hand that is going to take hold of the
 * visit is what a viewer follows, so it is slower than one that leaves it.
 */
const EMPTY_HANDED = [
  { person: "participant", from: 22, to: 40, most: 78 },
  { person: "worker", from: 40, to: 52, most: 130 },
  { person: "participant", from: 100, to: 120, most: 130 },
  { person: "worker", from: 99, to: 120, most: 80 },
  { person: "worker", from: 128, to: 142, most: 130 },
] as const;
const STUDIO_THEMES = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** Under a theme whose own curve sets out at full speed. */
const MOST_IN_ANY_THEME = 150;

/** How far a hand gets on every frame of a stretch. */
function _listSteps({
  person,
  from,
  to,
  ...shot
}: Readonly<
  Omit<Shot, "frame"> & {
    person: "participant" | "worker";
    from: number;
    to: number;
  }
>): number[] {
  const hands = Array.from({ length: to - from + 1 }, (_, index) => {
    return readHands({ ...shot, frame: from + index })[person];
  });
  return hands.slice(1).map(({ x, y }, index) => {
    return Math.hypot(x - hands[index].x, y - hands[index].y);
  });
}

(["default", "changed", "dense", "farCorner", "climbing"] as const).forEach(
  (name) => {
    const input = CALENDAR_INPUTS[name];

    test(`an empty hand gathers speed and slows down again: ${name}`, () => {
      STUDIO_THEMES.forEach((themeName) => {
        EMPTY_HANDED.forEach(({ most, ...stretch }) => {
          const steps = _listSteps({ input, themeName, ...stretch });
          const where = `${themeName} ${stretch.person} f${stretch.from}: ${steps.map(Math.round).join(" ")}`;
          const fastest = Math.max(...steps);
          assert.ok(fastest > 5 && fastest <= most, where);
          const moving = steps.filter((step) => {
            return step > 0.01;
          });
          assert.ok(moving[0] < fastest / 2, where);
          assert.ok(moving[moving.length - 1] < fastest / 2, where);
        });
      });
    });

    test(`an empty hand never jumps in any theme: ${name}`, () => {
      calendarStage.timingThemes.forEach((themeName) => {
        EMPTY_HANDED.forEach(({ most, ...stretch }) => {
          const steps = _listSteps({ input, themeName, ...stretch });
          const where = `${themeName} ${stretch.person} f${stretch.from}: ${steps.map(Math.round).join(" ")}`;
          assert.ok(Math.max(...steps) <= MOST_IN_ANY_THEME, where);
        });
      });
    });

    test(`the person's hand stays above the visit it reaches for: ${name}`, () => {
      calendarStage.timingThemes.forEach((themeName) => {
        [26, 28, 30, 32, 33, 34, 35, 36, 37, 38, 39, 40].forEach((frame) => {
          const { hands, visit, tab } = readCalendar({
            input,
            frame,
            themeName,
          });
          const where = `${themeName} f${frame}`;
          assert.ok(hands.participant.y <= visit.top, where);
          assert.ok(
            frame < 40 || getReach({ point: hands.participant, box: tab }) <= 2,
            where,
          );
        });
      });
    });
  },
);
