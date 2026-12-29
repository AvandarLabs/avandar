/**
 * What the roster says: who has which slot, which are free, and who has none.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { INPUTS, type InputName } from "./clinicInputs";
import {
  getInkByData,
  getWordsBox,
  readFrame,
  type ClinicFrame,
} from "./clinicStage";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../MobileClinicRelocation.schema";

type NumberTag = { value: string; box: Box };

/** The number inside a piece of ink that carries a `data-*` value. */
function _readTag({
  drawn,
  name,
  value,
}: Readonly<{
  drawn: ClinicFrame;
  name: string;
  value: string;
}>): NumberTag {
  const box = getUnion(getInkByData({ ink: drawn.ink, name, value }));
  assert.ok(box, `${name}=${value} is not painted`);
  const numbers = drawn.texts.filter(({ label, left, right, top, bottom }) => {
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    const isInX = x > box.left && x < box.right;
    return /^\d$/.test(label) && isInX && y > box.top && y < box.bottom;
  });
  assert.equal(numbers.length, 1, `${name}=${value} has one number`);
  return { value: numbers[0].label, box };
}

/** The people with a slot, each with it and its place in the input. */
function _getPairs(input: Input): Array<{
  person: Input["people"][number];
  slotId: string;
  slotNumber: string;
}> {
  return input.people.flatMap((person) => {
    const { slotId } = person;
    if (slotId === null) {
      return [];
    }
    const index = input.slots.map(prop("id")).indexOf(slotId);
    return [{ person, slotId, slotNumber: String(index + 1) }];
  });
}

function _getMiddle({ top, bottom }: Readonly<Box>): number {
  return (top + bottom) / 2;
}

const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

INPUT_NAMES.forEach((inputName) => {
  const input: Input = INPUTS[inputName];

  test(`a slot and its person carry the same number: ${inputName}`, () => {
    [102, 133, 150].forEach((frame) => {
      const drawn = readFrame({ frame, input });
      const pairs = _getPairs(input);
      pairs.forEach(({ person, slotId, slotNumber }) => {
        const [own, slot] = ["data-booking", "data-slot-tag"].map((name) => {
          return _readTag({ drawn, name, value: slotId });
        });
        assert.equal(own.value, slotNumber, `${person.id} on f${frame}`);
        assert.equal(slot.value, slotNumber, `${slotId} on f${frame}`);
        const [inPerson] = getInkByData({
          ink: drawn.ink,
          name: "data-booking",
          value: slotId,
        });
        assert.equal(inPerson.data["data-person-id"], person.id);
        const offset = Math.abs(_getMiddle(own.box) - _getMiddle(slot.box));
        assert.ok(offset <= 2, `${person.id} stands ${offset} from its slot`);
      });
      ["data-booking", "data-slot-tag"].forEach((name) => {
        const tagged = getInkByData({ ink: drawn.ink, name }).map(
          ({ data }) => {
            return data[name];
          },
        );
        assert.equal(new Set(tagged).size, pairs.length, `${name} f${frame}`);
      });
    });
  });
});

INPUT_NAMES.forEach((inputName) => {
  const input: Input = INPUTS[inputName];

  test(`free slots stay outlined and empty: ${inputName}`, () => {
    const drawn = readFrame({ frame: 150, input });
    const taken = _getPairs(input).map(prop("slotId"));
    input.slots.forEach(({ id }) => {
      const box = getInkByData({
        ink: drawn.ink,
        name: "data-slot-id",
        value: id,
      });
      assert.ok(box.length > 0, `${id} is gone`);
      const isTaken = taken.includes(id);
      assert.equal(box[0].data["data-occupied"], String(isTaken));
      const outline = getUnion(box)!;
      const numbers = drawn.texts.filter((text) => {
        const y = (text.top + text.bottom) / 2;
        const isInY = y > outline.top && y < outline.bottom;
        const isInX = text.left > outline.left && text.right < outline.right;
        return isInX && isInY;
      });
      assert.equal(numbers.length, isTaken ? 1 : 0, `${id}`);
    });
  });
});

INPUT_NAMES.forEach((inputName) => {
  const input: Input = INPUTS[inputName];

  test(`people without a slot form their own group: ${inputName}`, () => {
    const drawn = readFrame({ frame: 150, input });
    const rowsOf = (isUnbooked: boolean): Box[] => {
      return input.people
        .filter(({ slotId }) => {
          return (slotId === null) === isUnbooked;
        })
        .map(({ id }) => {
          const value = id;
          const { ink } = drawn;
          return getUnion(
            getInkByData({ ink, name: "data-person-id", value }),
          )!;
        });
    };
    const slotBottom = getUnion(
      getInkByData({ ink: drawn.ink, name: "data-slot-id" }),
    )!.bottom;
    const [unbooked, booked] = [true, false].map(rowsOf);
    assert.equal(unbooked.length + booked.length, input.people.length);
    unbooked.forEach(({ top }) => {
      assert.ok(top > slotBottom, "someone without a slot is among them");
    });
    booked.forEach(({ bottom }) => {
      assert.ok(bottom < slotBottom + 8, "someone with a slot is outside");
    });
    const divider = getInkByData({
      ink: drawn.ink,
      name: "data-unbooked-rule",
    });
    assert.equal(divider.length > 0, unbooked.length > 0);
  });
});

test("people without a slot stand further off than one row from the next", () => {
  const input: Input = INPUTS["most-rows"];
  const { ink } = readFrame({ frame: 150, input });
  const slotYs = input.slots.map(({ id }) => {
    return _getMiddle(
      getUnion(getInkByData({ ink, name: "data-slot-id", value: id }))!,
    );
  });
  const unbookedYs = input.people
    .filter(({ slotId }) => {
      return slotId === null;
    })
    .map(({ id: value }) => {
      const glyph = getInkByData({ ink, name: "data-person-glyph", value });
      return _getMiddle(getUnion(glyph)!);
    });
  const pitch = slotYs[1] - slotYs[0];
  const distance = Math.min(...unbookedYs) - Math.max(...slotYs);
  assert.ok(distance >= pitch + 12, `${distance} with rows of ${pitch}`);
});

/** The totals of an input, by the words next to them. */
function _getTotals(input: Input): Array<{ label: string; value: string }> {
  const { copy, people, slots, showSlotLedger } = input;
  const numBooked = _getPairs(input).length;
  const slotTotals = [
    { label: copy.slots, value: `${numBooked} / ${slots.length}` },
    { label: copy.open, value: String(slots.length - numBooked) },
  ];
  return [
    { label: copy.people, value: String(people.length) },
    { label: copy.booked, value: String(numBooked) },
    { label: copy.unbooked, value: String(people.length - numBooked) },
    ...(showSlotLedger ? slotTotals : []),
  ];
}

const COUNTED: InputName[] = [
  "default",
  "changed",
  "no-ledger",
  "rotated-words",
  "last-slot-only",
  "empty-ids",
];

COUNTED.forEach((inputName) => {
  const input: Input = INPUTS[inputName];

  test(`every total stands beside its words: ${inputName}`, () => {
    const drawn = readFrame({ frame: 150, input });
    _getTotals(input).forEach(({ label, value }) => {
      const words = getWordsBox({ drawn, label });
      const figure = drawn.texts.find((text) => {
        const gap = words.left - text.right;
        const isLevel = Math.abs(_getMiddle(text) - words.top) < 14;
        return text.label === value && gap > 0 && gap < 40 && isLevel;
      });
      assert.ok(figure, `${value} does not stand beside ${label}`);
    });
  });
});

test("hiding the slot ledger hides the slot totals and nothing else", () => {
  const [shown, hidden] = [INPUTS.default, INPUTS["no-ledger"]].map((input) => {
    return readFrame({ frame: 150, input });
  });
  const { slots, open } = INPUTS.default.copy;
  const readLabels = ({ texts }: ClinicFrame): string[] => {
    return texts.map(prop("label"));
  };
  const labels = readLabels(hidden);
  assert.deepEqual(
    readLabels(shown).filter((label) => {
      return !labels.includes(label);
    }),
    ["3 / 4", slots, open],
  );
  INPUTS.default.slots.forEach(({ label }) => {
    assert.ok(labels.includes(label), `${label} is gone`);
  });
});

test("booked and unbooked stand under all people, and open slots under all", () => {
  const { copy } = INPUTS.default;
  const drawn = readFrame({ frame: 150, input: INPUTS.default });
  const [people, booked, unbooked, slots, open] = [
    copy.people,
    copy.booked,
    copy.unbooked,
    copy.slots,
    copy.open,
  ].map((label) => {
    return getWordsBox({ drawn, label });
  });
  [booked, unbooked].forEach(({ left, top }) => {
    assert.ok(left > people.left, "a part stands no further in than its total");
    assert.ok(top > people.bottom);
  });
  assert.equal(booked.left, unbooked.left);
  assert.ok(open.left > slots.left);
  assert.ok(open.top > slots.bottom);
  assert.ok(slots.top > unbooked.bottom);
});

test("nothing says who is booked before the clinic docks", () => {
  const { slots, people } = INPUTS.default;
  [30, 60, 84].forEach((frame) => {
    const drawn = readFrame({ frame, input: INPUTS.default });
    [...slots, ...people].forEach(({ label }) => {
      assert.ok(getWordsBox({ drawn, label }), `${label} on f${frame}`);
    });
    const colorsOf = (name: string): string[] => {
      const ink = getInkByData({ ink: drawn.ink, name });
      return [...new Set(ink.map(prop("color")))].sort();
    };
    assert.equal(colorsOf("data-person-id").length, 1, `people on f${frame}`);
    assert.equal(colorsOf("data-slot-id").length, 2, `slots on f${frame}`);
  });
});
