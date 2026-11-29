/** School Cost Satchel face, clearance, worksurface, and bracket bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { HandoverConvoyPracticeSatchelFixtures as Helpers } from "./HandoverConvoyPracticeSatchelFixtures";
import type { Input } from "../presets/SchoolCostSatchel/SchoolCostSatchel.schema";

const BASE_INPUT: Input = {
  expenses: [
    { id: "book", label: "sum", object: "book", amount: 3 },
    { id: "fare", label: "van", object: "ticket", amount: 2 },
    { id: "clothing", label: "axe", object: "clothing", amount: 1 },
  ],
  periodLabel: "one term",
  unitLabel: "example credits",
  sceneLabels: {
    learner: "learner a",
    school: "example school",
    total: "listed cost",
  },
  showExpenseShares: true,
  unpackOrder: "input-order",
  caption: "example costs, not an affordability test",
};

test("school-cost-satchel separates narrow and wide faces on school heading", () => {
  const input: Input = {
    ...BASE_INPUT,
    sceneLabels: {
      ...BASE_INPUT.sceneLabels,
      school: "WWWWWWWW WWWWWWWW WWWWWg",
    },
  };
  const mono = Helpers.report(
    "school-cost-satchel",
    input,
    Helpers.patchDataText({ font: "jetbrainsMono", lineHeight: 2.05 }),
  );
  const inter = Helpers.report(
    "school-cost-satchel",
    input,
    Helpers.patchDataText({ font: "inter", lineHeight: 2.05 }),
  );
  assert.equal(mono.ok, true);
  assert.equal(inter.ok, false);
  assert.ok(
    inter.issues.some((issue) => {
      return (
        issue.slotId === "sceneLabels.school" &&
        issue.reason === "height-overflow"
      );
    }),
  );
});

function _getSlotBounds(
  input: Readonly<Input>,
  source: ReturnType<typeof Helpers.patchDataText>,
  slotId: string,
): NonNullable<ReturnType<typeof Helpers.slots>[number]["availableBounds"]> {
  const slot = Helpers.slots("school-cost-satchel", input, source).find(
    (candidate) => {
      return candidate.slotId === slotId;
    },
  );
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("school-cost-satchel enforces obstacle-free vertical text clearance between total label and caption", () => {
  const themeSource = Helpers.patchDataText({
    font: "inter",
    lineHeight: 2.1,
    weight: 700,
    letterSpacing: 0.25,
  });
  const whitespaceInput: Input = {
    ...BASE_INPUT,
    caption: "   ",
    sceneLabels: {
      ...BASE_INPUT.sceneLabels,
      total: "WWWWWWWW WWWWWWWW WWWWWg",
    },
  };
  const collidingInput: Input = {
    ...whitespaceInput,
    caption: "Example caption",
  };
  const passReport = Helpers.report(
    "school-cost-satchel",
    whitespaceInput,
    themeSource,
  );
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = Helpers.report(
    "school-cost-satchel",
    collidingInput,
    themeSource,
  );
  assert.equal(failReport.ok, false);
  assert.ok(
    failReport.issues.some((issue) => {
      return (
        issue.slotId === "sceneLabels.total" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(failReport.issues),
  );
  assert.ok(
    _getSlotBounds(collidingInput, themeSource, "sceneLabels.total").height <
      _getSlotBounds(whitespaceInput, themeSource, "sceneLabels.total").height,
  );
});

test("school-cost-satchel guards worksurface stroke bottom and total bracket", () => {
  assert.equal(Helpers.report("school-cost-satchel", BASE_INPUT).ok, true);
  const capitalized = Helpers.report("school-cost-satchel", {
    ...BASE_INPUT,
    expenses: [
      { ...BASE_INPUT.expenses[0], label: "Sum" },
      BASE_INPUT.expenses[1],
      BASE_INPUT.expenses[2],
    ],
  });
  assert.equal(capitalized.ok, false);
  assert.ok(
    capitalized.issues.some((issue) => {
      return (
        issue.slotId === "expenses.0.label" &&
        issue.reason === "height-overflow"
      );
    }),
  );
  const totalLabel = Helpers.slots("school-cost-satchel", BASE_INPUT).find(
    propEq("slotId", "sceneLabels.total"),
  );
  assert.ok(totalLabel?.availableBounds);
  assert.ok(
    totalLabel.availableBounds.x + totalLabel.availableBounds.width <= 332.5,
  );
});
