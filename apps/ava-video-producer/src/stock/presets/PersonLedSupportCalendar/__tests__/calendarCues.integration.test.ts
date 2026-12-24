import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { CALENDAR_INPUTS, calendarStage } from "./calendarStage";
import { getReach, listQuarters, readCalendar } from "./readCalendar";
import type { Input } from "../PersonLedSupportCalendar.schema";

const { draw, makeElement, timingThemes } = calendarStage;
const { default: input } = CALENDAR_INPUTS;

function _hasWord({
  words,
  label,
}: Readonly<{
  words: ReturnType<typeof readCalendar>["words"];
  label: string;
}>): boolean {
  return words.some((word) => {
    return word.label === label;
  });
}

test("the visit waits outside the calendar with its name inside it", () => {
  timingThemes.forEach((themeName) => {
    [12, 18, 24].forEach((frame) => {
      const shot = readCalendar({ input, frame, themeName });
      const cells = [
        ...shot.markup.matchAll(/data-planner-cell="[^"]*"[^>]* y="([\d.]+)"/g),
      ].map(([, y]) => {
        return Number(y);
      });
      assert.equal(cells.length, 4);
      assert.ok(shot.visit.bottom < Math.min(...cells), themeName);
      assert.ok(!shot.isSolid, themeName);
    });
  });
});

test("the visit's name stays inside its card on the whole way", () => {
  Object.values(CALENDAR_INPUTS).forEach((calendar) => {
    const { label } = calendar.commitments.find(({ kind }) => {
      return kind === "support";
    })!;
    listQuarters(12, 121).forEach((frame) => {
      const { words, visit } = readCalendar({ input: calendar, frame });
      const names = words.filter((word) => {
        return word.label === label && isInside(word, visit);
      });
      assert.equal(names.length, label === "" ? 0 : 1, `f${frame}`);
    });
  });
});

test("the worker brings the visit, then the person has its tab in hand", () => {
  timingThemes.forEach((themeName) => {
    listQuarters(12, 100).forEach((frame) => {
      const { hands, tab } = readCalendar({ input, frame, themeName });
      const where = `${themeName} f${frame}`;
      if (frame <= 36) {
        assert.ok(getReach({ point: hands.worker, box: tab }) <= 2, where);
      }
      if (frame >= 40) {
        assert.ok(getReach({ point: hands.participant, box: tab }) <= 2, where);
      }
      if (frame >= 52) {
        assert.ok(getReach({ point: hands.worker, box: tab }) > 6, where);
      }
    });
  });
});

test("the visit rests beside the taken card from f36 until f52", () => {
  timingThemes.forEach((themeName) => {
    const rest = readCalendar({ input, frame: 36, themeName });
    listQuarters(36, 52).forEach((frame) => {
      const { visit, taken } = readCalendar({ input, frame, themeName });
      assert.deepEqual(visit, rest.visit, `${themeName} f${frame}`);
      assert.ok(!isOverlapping(visit, taken[0]), `${themeName} f${frame}`);
      assert.ok(Math.abs(visit.bottom - taken[0].bottom) < 1, themeName);
    });
  });
});

test("one dashed visit until f120, then solid with the words in one frame", () => {
  timingThemes.forEach((themeName) => {
    const { taken } = readCalendar({ input, frame: 12, themeName });
    [52, 76, 99, 100, 110, 119, 119.75].forEach((frame) => {
      const shot = readCalendar({ input, frame, themeName });
      assert.ok(!shot.isSolid, `${themeName} f${frame}`);
      assert.ok(!_hasWord({ words: shot.words, label: "Time agreed" }));
      assert.deepEqual(shot.taken, taken, `${themeName} f${frame}`);
    });
    const docked = readCalendar({ input, frame: 100, themeName });
    const agreed = readCalendar({ input, frame: 120, themeName });
    assert.deepEqual(agreed.visit, docked.visit, themeName);
    assert.deepEqual(agreed.taken, taken, themeName);
    assert.ok(agreed.isSolid, themeName);
    assert.ok(_hasWord({ words: agreed.words, label: "Time agreed" }));
    const { hands, tab } = agreed;
    assert.ok(getReach({ point: hands.worker, box: tab }) <= 2, themeName);
    assert.ok(getReach({ point: hands.participant, box: tab }) > 6, themeName);
  });
});

test("the visit gets on all the time and lands without a jump", () => {
  timingThemes.forEach((themeName) => {
    [CALENDAR_INPUTS.default, CALENDAR_INPUTS.farCorner].forEach((calendar) => {
      [
        [24, 36],
        [52, 100],
      ].forEach(([from, to]) => {
        const isFar = calendar === CALENDAR_INPUTS.farCorner;
        // The largest calendar takes long to draw, so only its landing counts.
        const steps = listQuarters(isFar ? to - 4 : from, to).map((frame) => {
          return readCalendar({ input: calendar, frame, themeName }).visit;
        });
        const lengths = steps.slice(1).map((box, index) => {
          return (
            Math.abs(box.left - steps[index].left) +
            Math.abs(box.top - steps[index].top)
          );
        });
        const [before, last] = lengths.slice(-2);
        assert.ok(last <= 1.5 * before + 0.5, `${themeName} ${before} ${last}`);
        const stops = lengths.slice(8, -8).filter((length) => {
          return length < 0.01;
        });
        assert.deepEqual(stops, [], `${themeName} f${from}`);
      });
    });
  });
});

test("the first proposal leaves an empty outline, and only if asked for", () => {
  const getGhost = (shot: { input: Input; frame: number }) => {
    return draw(shot).match(/<[^>]*data-proposal-ghost[^>]*>/g);
  };
  assert.equal(getGhost({ input, frame: 51.75 }), null);
  assert.equal(getGhost({ input, frame: 52 })?.length, 1);
  assert.equal(
    getGhost({ input: CALENDAR_INPUTS.afternoonGhost, frame: 150 })?.length,
    1,
  );
  assert.equal(getGhost({ input: CALENDAR_INPUTS.changed, frame: 150 }), null);
  [CALENDAR_INPUTS.changed, CALENDAR_INPUTS.afternoonGhost].forEach(
    (calendar) => {
      const { words, visit } = readCalendar({ input: calendar, frame: 150 });
      const names = words.filter(({ label }) => {
        return label === "Planning visit";
      });
      assert.equal(names.length, 1);
      assert.ok(isInside(names[0], visit));
    },
  );
});

test("the taken cell is marked once while the visit stands in it", () => {
  timingThemes.forEach((themeName) => {
    const isMarked = (frame: number): boolean => {
      return draw({ input, frame, themeName }).includes(
        "data-conflict-outline",
      );
    };
    assert.deepEqual([36, 44, 52, 150].map(isMarked), [
      false,
      true,
      false,
      false,
    ]);
  });
});

test("everything rests once both hands are back", () => {
  timingThemes.forEach((themeName) => {
    assert.equal(
      draw({ input, frame: 142, themeName }),
      draw({ input, frame: 165, themeName }),
      themeName,
    );
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 38, 74, 119, 12, 120, 60, 24, 179, 0, 100, 52];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: CALENDAR_INPUTS.farCorner });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
