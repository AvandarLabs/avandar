import assert from "node:assert/strict";
import test from "node:test";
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

test("school-cost-satchel enforces obstacle-free expense label to amount clearance", () => {
  const themeSource = Helpers.patchDataText({
    font: "figtreeStudio",
    lineHeight: 2.15,
  });
  const passingInput: Input = {
    ...BASE_INPUT,
    expenses: [
      { ...BASE_INPUT.expenses[0], label: "mmmmm mmmmm" },
      BASE_INPUT.expenses[1],
      BASE_INPUT.expenses[2],
    ],
  };
  const collidingInput: Input = {
    ...BASE_INPUT,
    expenses: [
      { ...BASE_INPUT.expenses[0], label: "mmmmm mmmmm mmmmm mmmg" },
      BASE_INPUT.expenses[1],
      BASE_INPUT.expenses[2],
    ],
  };
  assert.equal(
    Helpers.report("school-cost-satchel", passingInput, themeSource).ok,
    true,
  );
  const failed = Helpers.report(
    "school-cost-satchel",
    collidingInput,
    themeSource,
  );
  assert.equal(failed.ok, false);
  assert.ok(
    failed.issues.some((issue) => {
      return (
        issue.slotId === "expenses.0.label" &&
        issue.reason === "height-overflow"
      );
    }),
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
    (slot) => {
      return slot.slotId === "sceneLabels.total";
    },
  );
  assert.ok(totalLabel?.availableBounds);
  assert.ok(
    totalLabel.availableBounds.x + totalLabel.availableBounds.width <= 332.5,
  );
});
