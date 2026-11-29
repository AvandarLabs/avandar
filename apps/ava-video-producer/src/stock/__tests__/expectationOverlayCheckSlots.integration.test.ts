import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";

const preset = "expectation-overlay-check";

test("expectation overlay declares exact sheet values, repeated labels and delayed verdicts", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(fixtures.slots(preset, input).map(prop("slotId")), [
    "exampleLabel",
    ...input.tests.flatMap((_, index) => {
      return [
        `tests.${index}.label`,
        `tests.${index}.inputLabel`,
        `tests.${index}.labels.expected`,
        `tests.${index}.labels.observed`,
        `tests.${index}.expected`,
        `tests.${index}.observed`,
        `tests.${index}.verdict`,
      ];
    }),
  ]);
  const minimum = stockContracts[preset].fixtures.find(
    propEq("id", "minimum"),
  )!.input;
  assert.equal(
    fixtures.slots(preset, minimum).some(propEq("slotId", "tests.0.observed")),
    false,
  );
  const hidden = fixtures.slots(preset, { ...input, showInputs: false });
  assert.equal(
    hidden.some((slot) => {
      return slot.slotId.endsWith(".inputLabel");
    }),
    false,
  );
});

test("expectation overlay preserves shipped Classic and curated fixture outcomes", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    ["arial", "figtreeStudio", "inter", "jetbrainsMono"].forEach((font) => {
      const report = fixtures.report(
        preset,
        fixture.input,
        getChartSource(font),
      );
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
    });
  });
});
