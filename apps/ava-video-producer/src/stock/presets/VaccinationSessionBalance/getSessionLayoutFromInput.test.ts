import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { getSessionLayoutFromInput } from "./getSessionLayoutFromInput";
import { DEFAULT_INPUT } from "./VaccinationSessionBalance.fixtures";
import { inputSchema, type Input } from "./VaccinationSessionBalance.schema";

type Outcome = "remaining" | "discarded";

/** A used unit is written as its person's index, others as their outcome. */
function _makeInput(outcomes: ReadonlyArray<Outcome | number>): Input {
  const people = [...new Set(outcomes)].filter((outcome) => {
    return typeof outcome === "number";
  });
  return inputSchema.parse({
    ...DEFAULT_INPUT,
    units: outcomes.map((outcome, index) => {
      return typeof outcome === "number"
        ? {
            id: `u${index}`,
            outcome: "administered",
            recipientId: `p${outcome}`,
          }
        : { id: `u${index}`, outcome, recipientId: null };
    }),
    recipients: people.sort().map((person) => {
      return { id: `p${person}`, label: `Person ${person}` };
    }),
  });
}

const ONE_REMAINING = _makeInput(["remaining"]);
const ONE_USED = _makeInput([0]);
const SIX_PEOPLE = _makeInput([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
const ONE_PERSON = _makeInput(
  Array.from({ length: 12 }, () => {
    return 0;
  }),
);

test("each unit rises from its own port to its own overhead lane", () => {
  const { units } = getSessionLayoutFromInput(SIX_PEOPLE);
  assert.deepEqual(
    units.map(prop("portX")),
    [54, 68, 82, 96, 110, 124, 138, 152, 166, 180, 194, 208],
  );
  assert.deepEqual(
    units.map(prop("laneY")),
    [180, 168, 156, 144, 132, 120, 108, 96, 84, 72, 60, 48],
  );
});

test("no unit starts a leg before every unit has finished the previous one", () => {
  [ONE_REMAINING, DEFAULT_INPUT, SIX_PEOPLE].forEach((input) => {
    const { units } = getSessionLayoutFromInput(input);
    const getLatest = (values: number[]) => {
      return Math.max(...values);
    };
    const getEarliest = (values: number[]) => {
      return Math.min(...values);
    };
    assert.ok(
      getLatest(units.map(prop("liftedAt"))) <
        getEarliest(units.map(prop("travelAt"))),
    );
    assert.ok(
      getLatest(units.map(prop("arrivedAt"))) <
        getEarliest(units.map(prop("descendAt"))),
    );
  });
});

test("units take the approved three-cohort landing schedule", () => {
  const { units, lastLandAt, totalsAt } =
    getSessionLayoutFromInput(DEFAULT_INPUT);
  assert.deepEqual(units.map(prop("liftAt")), [44, 46, 48, 44, 46, 48]);
  assert.deepEqual(units.map(prop("travelAt")), [65, 66, 67, 65, 66, 67]);
  assert.deepEqual(units.map(prop("descendAt")), [90, 91, 92, 90, 91, 92]);
  assert.deepEqual(units.map(prop("landAt")), [104, 106, 108, 104, 106, 108]);
  assert.equal(lastLandAt, 108);
  assert.equal(totalsAt, 109);
});

test("totals wait for frame 109 even when the only unit lands earlier", () => {
  const { lastLandAt, totalsAt } = getSessionLayoutFromInput(ONE_REMAINING);
  assert.equal(lastLandAt, 104);
  assert.equal(totalsAt, 109);
});

test("a session without used units has no recipient pocket", () => {
  assert.deepEqual(getSessionLayoutFromInput(ONE_REMAINING).recipients, []);
});

test("pockets abut from x 296 and widen by 14 for each unit", () => {
  const { recipients } = getSessionLayoutFromInput(
    _makeInput([0, 1, 0, 2, "remaining", 0]),
  );
  assert.deepEqual(recipients.map(prop("pocket")), [
    { x: 296, width: 66, k: 3, centerX: 322 },
    { x: 362, width: 38, k: 1, centerX: 374 },
    { x: 400, width: 38, k: 1, centerX: 412 },
  ]);
});

test("used units rest in their own recipient's pocket in authored order", () => {
  const { units } = getSessionLayoutFromInput(
    _makeInput([1, 0, 1, "discarded", 0]),
  );
  assert.deepEqual(
    units.filter(propEq("outcome", "administered")).map((unit) => {
      return [unit.recipientId, unit.terminalX, unit.terminalY];
    }),
    [
      ["p1", 360, 294],
      ["p0", 308, 294],
      ["p1", 374, 294],
      ["p0", 322, 294],
    ],
  );
});

test("remaining and lost units pack nine pixels apart in their own trays", () => {
  const { units } = getSessionLayoutFromInput(
    _makeInput(["discarded", "remaining", "discarded", "remaining"]),
  );
  assert.deepEqual(
    units.map((unit) => {
      return [unit.terminalX, unit.terminalY];
    }),
    [
      [825, 414],
      [695, 274],
      [834, 414],
      [704, 274],
    ],
  );
});

test("twelve units for one or six people fit the 312 pixel pocket budget", () => {
  [ONE_PERSON, SIX_PEOPLE].forEach((input) => {
    const { recipients } = getSessionLayoutFromInput(input);
    const last = recipients.at(-1)?.pocket;
    assert.ok(last);
    assert.ok(last.x + last.width <= 296 + 312);
  });
});

test("every recipient is ready six frames before their first unit lands", () => {
  [ONE_USED, DEFAULT_INPUT, SIX_PEOPLE, ONE_PERSON].forEach((input) => {
    const { units, recipients } = getSessionLayoutFromInput(input);
    recipients.forEach(({ id, revealAt, readyAt }) => {
      const firstLanding = Math.min(
        ...units.filter(propEq("recipientId", id)).map(prop("landAt")),
      );
      assert.ok(readyAt <= firstLanding - 6);
      assert.ok(revealAt < readyAt);
    });
  });
});

test("label slots stay in the panel and never overlap within a row", () => {
  [ONE_USED, DEFAULT_INPUT, SIX_PEOPLE, ONE_PERSON].forEach((input) => {
    const slots = getSessionLayoutFromInput(input).recipients.map(
      prop("labelSlot"),
    );
    slots.forEach((slot) => {
      assert.ok(slot.x - slot.width / 2 >= 282);
      assert.ok(slot.x + slot.width / 2 <= 644);
    });
    slots.slice(2).forEach((slot, index) => {
      const previous = slots[index];
      assert.equal(slot.y, previous.y);
      assert.ok(slot.x - previous.x >= slot.width + 6);
    });
  });
});
