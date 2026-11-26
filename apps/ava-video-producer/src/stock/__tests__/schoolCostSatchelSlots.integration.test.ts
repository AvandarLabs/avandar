import assert from "node:assert/strict";
import test from "node:test";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { schoolCostSatchelContract } from "../presets/SchoolCostSatchel/SchoolCostSatchel.contract";
import {
  DEFAULT_INPUT,
  changedInput,
  denseInput,
  equalTupleInput,
  fixtures,
  minimumInput,
} from "../presets/SchoolCostSatchel/SchoolCostSatchel.fixtures";
import {
  inputSchema,
  type Input,
} from "../presets/SchoolCostSatchel/SchoolCostSatchel.schema";
import { HandoverConvoyPracticeSatchelFixtures as Helpers } from "./HandoverConvoyPracticeSatchelFixtures";

const PASSING_LOWERCASE_INPUT: Input = {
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

test("school-cost-satchel contract binds inputSchema by reference", () => {
  assert.equal(
    schoolCostSatchelContract.textLayout.structuralSchema,
    inputSchema,
  );
});

test("school-cost-satchel declares exact slot inventory for shares and order", () => {
  const withShares = Helpers.slots("school-cost-satchel", {
    ...DEFAULT_INPUT,
    unpackOrder: "largest-first",
  }).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(withShares, [
    "periodLabel",
    "unitLabel",
    "sceneLabels.school",
    "expenses.0.label",
    "expenses.0.amount",
    "expenses.0.share",
    "expenses.1.label",
    "expenses.1.amount",
    "expenses.1.share",
    "expenses.2.label",
    "expenses.2.amount",
    "expenses.2.share",
    "sceneLabels.learner",
    "sceneLabels.total",
    "total",
    "caption",
  ]);
  const withoutShares = Helpers.slots("school-cost-satchel", minimumInput).map(
    (slot) => {
      return slot.slotId;
    },
  );
  assert.equal(withoutShares.length, 11);
  assert.equal(
    withoutShares.some((slotId) => {
      return slotId.endsWith(".share");
    }),
    false,
  );
});

test("school-cost-satchel omits expense slots never mounted within 0..179", () => {
  const wideStagger = Helpers.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: 0.8 },
            multiplier: { selectedStagger: 3 },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.selectedStagger",
            },
          },
        },
      },
    },
  });
  const fiveExpenseInput: Input = {
    ...PASSING_LOWERCASE_INPUT,
    expenses: [
      { id: "book", label: "sum", object: "book", amount: 3 },
      { id: "fare", label: "van", object: "ticket", amount: 2 },
      { id: "clothing", label: "axe", object: "clothing", amount: 1 },
      { id: "meal", label: "cup", object: "meal", amount: 2 },
      { id: "slip", label: "pen", object: "fee-slip", amount: 1 },
    ],
  };
  const slotIds = Helpers.slots(
    "school-cost-satchel",
    fiveExpenseInput,
    wideStagger,
  ).map((slot) => {
    return slot.slotId;
  });
  assert.ok(slotIds.includes("expenses.3.label"));
  assert.ok(slotIds.includes("expenses.3.amount"));
  assert.ok(slotIds.includes("expenses.3.share"));
  assert.equal(slotIds.includes("expenses.4.label"), false);
  assert.equal(slotIds.includes("expenses.4.amount"), false);
  assert.equal(slotIds.includes("expenses.4.share"), false);
});

test("school-cost-satchel classifies shipped fixtures honestly", () => {
  fixtures.forEach((fixture) => {
    const classic = Helpers.report(
      "school-cost-satchel",
      fixture.input,
      VideoThemeSnapshots.classicSource,
    );
    assert.equal(classic.ok, true, `${fixture.id} must pass under Classic`);
  });
  const dense = Helpers.report("school-cost-satchel", denseInput);
  assert.equal(dense.ok, false);
  assert.ok(
    dense.issues.some((issue) => {
      return issue.reason === "unsupported-sequence";
    }),
  );
  [DEFAULT_INPUT, minimumInput, changedInput, equalTupleInput].forEach(
    (fixtureInput) => {
      const report = Helpers.report("school-cost-satchel", fixtureInput);
      assert.equal(report.ok, false);
      assert.ok(
        report.issues.every((issue) => {
          return (
            issue.slotId.endsWith(".label") &&
            issue.reason === "height-overflow"
          );
        }),
      );
    },
  );
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const control = Helpers.report(
      "school-cost-satchel",
      PASSING_LOWERCASE_INPUT,
      Helpers.theme(font),
    );
    assert.equal(control.ok, true, `${font} must admit lowercase control`);
  });
});
