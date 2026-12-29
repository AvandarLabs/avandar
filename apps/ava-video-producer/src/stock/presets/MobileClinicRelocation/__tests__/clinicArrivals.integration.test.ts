/**
 * People on their way to their slots: beside none of them until the clinic
 * docks, and then into the row of their own.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { assertPaintStandsFree } from "./clinicClearance";
import { INPUTS, type InputName } from "./clinicInputs";
import {
  EXACT,
  findDock,
  getInkByData,
  getStrongest,
  readFrame,
  readInk,
  themeNames,
} from "./clinicStage";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../MobileClinicRelocation.schema";

/** The middle of whatever a `data-*` value stands around. */
function _getMiddle({
  ink,
  name,
  value,
}: Readonly<{ ink: readonly Ink[]; name: string; value: string }>): number {
  const { top, bottom } = getUnion(getInkByData({ ink, name, value }))!;
  return (top + bottom) / 2;
}

type PersonPlace = { id: string; y: number; slotY: number };

/** Where everyone with a slot stands, and where their slot is. */
function _getPlaces({
  ink,
  input,
}: Readonly<{ ink: readonly Ink[]; input: Input }>): PersonPlace[] {
  return input.people.flatMap(({ id, slotId }) => {
    return slotId === null
      ? []
      : [
          {
            id,
            y: _getMiddle({ ink, name: "data-person-glyph", value: id }),
            slotY: _getMiddle({ ink, name: "data-slot-id", value: slotId }),
          },
        ];
  });
}

/** How far a figure's painted middle is under the middle of its row. */
function _getFigureDrop(input: Input): number {
  const ink = readInk({ frame: 150, input });
  const [{ y, slotY }] = _getPlaces({ ink, input });
  return y - slotY;
}

/** Inputs in which someone has a slot and another slot is free. */
const PARTLY_BOOKED: InputName[] = [
  "default",
  "last-slot-only",
  "most-rows",
  "empty-ids",
];

PARTLY_BOOKED.forEach((inputName) => {
  test(`nobody stands at a slot before the dock: ${inputName}`, () => {
    const input: Input = INPUTS[inputName];
    const drop = _getFigureDrop(input);
    [36, 60, 84].forEach((frame) => {
      const ink = readInk({ frame, input });
      const slotYs = input.slots.map(({ id: value }) => {
        return _getMiddle({ ink, name: "data-slot-id", value });
      });
      const pitch = slotYs[1] - slotYs[0];
      _getPlaces({ ink, input }).forEach(({ id, y }) => {
        const nearest = Math.min(
          ...slotYs.map((slotY) => {
            return Math.abs(y - drop - slotY);
          }),
        );
        const found = `${id} is ${nearest} from a slot on f${frame}`;
        assert.ok(nearest >= pitch / 3, found);
      });
    });
  });
});

/** One person, who has the last slot and so the longest way to it. */
const LONGEST_WAY: Input = {
  ...INPUTS["last-slot-only"],
  people: INPUTS["last-slot-only"].people.filter(({ slotId }) => {
    return slotId !== null;
  }),
};

test("people come in with the row they wait under", () => {
  const input: Input = INPUTS["last-slot-only"];
  const whole = readInk({ frame: 36, input });
  const [{ id, y }] = _getPlaces({ ink: whole, input });
  const above = input.slots.filter(({ id: value }) => {
    return _getMiddle({ ink: whole, name: "data-slot-id", value }) < y;
  });
  const parts = [
    { name: "data-person-id", value: id },
    { name: "data-slot-id", value: above[above.length - 1].id },
    { name: "data-slot-id", value: input.slots[0].id },
  ];
  const strengths = [13, 15, 17, 19, 21].map((frame) => {
    const ink = readInk({ frame, themeName: "wide-stagger", input });
    return parts.map((part) => {
      return getStrongest(getInkByData({ ink, ...part }));
    });
  });
  strengths.forEach(([person, own]) => {
    assert.equal(person, own);
  });
  const isLater = strengths.some(([person, , first]) => {
    return person < first;
  });
  assert.ok(isLater, "every row comes in at once");
});

themeNames.forEach((themeName) => {
  test(`people step into their rows from the dock on: ${themeName}`, () => {
    const input = LONGEST_WAY;
    const dock = findDock({ themeName, input });
    const read = (frame: number): number => {
      const ink = readInk({ frame, themeName, input });
      const [{ y, slotY }] = _getPlaces({ ink, input });
      return slotY - y;
    };
    const waiting = read(36);
    assert.ok(waiting > 20, `${waiting} from the slot on f36`);
    getQuarterFrames({ from: dock - 2, to: dock }).forEach((frame) => {
      const found = read(frame);
      assert.ok(Math.abs(found - waiting) < EXACT, `${found} on f${frame}`);
    });
    const steps = getQuarterFrames({ from: dock, to: 102 }).map(read);
    assert.ok(steps[4] < waiting, "nobody moves on the frame after the dock");
    steps.slice(1).forEach((distance, index) => {
      const step = distance - steps[index];
      assert.ok(step <= EXACT, `turns back by ${step} at step ${index}`);
    });
    const arrived = steps[steps.length - 1];
    assert.ok(Math.abs(arrived - read(150)) < EXACT, `${arrived} on f102`);
  });
});

/** Themes with the widest lines, the loosest letters and the slowest steps. */
const STEPPING_THEMES = [
  "classic",
  "inter-studio",
  "thickest-lines",
  "wildest-lines",
  "widest-tracking-tall",
  "slow-tempo",
];

STEPPING_THEMES.forEach((themeName) => {
  test(`nobody touches anything on the way: ${themeName}`, () => {
    const isClassic = themeName === "classic";
    PARTLY_BOOKED.forEach((inputName) => {
      const input: Input = INPUTS[inputName];
      getQuarterFrames({ from: 84, to: 102 })
        .filter((_, index) => {
          return isClassic || index % 6 === 0;
        })
        .forEach((frame) => {
          const drawn = readFrame({ frame, themeName, input });
          const name = `${themeName} ${inputName} f${frame}`;
          assertPaintStandsFree({ drawn, input, name });
        });
    });
  });
});

test("everyone without a slot and every slot stays in place", () => {
  const input = INPUTS.default;
  const read = (frame: number): number[] => {
    const ink = readInk({ frame, input });
    const slots = input.slots.map(({ id: value }) => {
      return _getMiddle({ ink, name: "data-slot-id", value });
    });
    const unbooked = input.people
      .filter(({ slotId }) => {
        return slotId === null;
      })
      .map(({ id: value }) => {
        return _getMiddle({ ink, name: "data-person-glyph", value });
      });
    return [...slots, ...unbooked];
  };
  const usual = read(36);
  [60, 84, 88, 95, 102, 150].forEach((frame) => {
    read(frame).forEach((y, index) => {
      assert.ok(Math.abs(y - usual[index]) <= 0.5, `${index} on f${frame}`);
    });
  });
});

test("a full roster has nowhere else to wait and stands in its rows", () => {
  const input: Input = INPUTS["rotated-words"];
  const [first, last] = [36, 150].map((frame) => {
    return _getPlaces({ ink: readInk({ frame, input }), input });
  });
  first.forEach(({ y }, index) => {
    assert.ok(Math.abs(y - last[index].y) < EXACT);
  });
});
