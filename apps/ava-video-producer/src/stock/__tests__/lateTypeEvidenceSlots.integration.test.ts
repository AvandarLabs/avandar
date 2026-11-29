import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralLiteralFixtures as fixtures } from "./GeneralLiteralFixtures";

const preset = "late-type-evidence";

test("late evidence declares all lexical sources and delayed outputs with the actual body counter", () => {
  const input = stockContracts[preset].defaultInput;
  const slots = fixtures.slots(preset, input);
  assert.deepEqual(
    slots.map((slot) => {
      return slot.slotId;
    }),
    [
      "copy.context",
      "labels.column",
      "copy.source",
      "copy.result",
      "labels.provisional",
      "labels.rows",
      "labels.text",
      "values.count",
      ...input.values.map((_, index) => {
        return `values.${index}.source`;
      }),
      ...input.values.map((_, index) => {
        return `values.${index}.output`;
      }),
    ],
  );
  assert.equal(
    slots.find((slot) => {
      return slot.slotId === "values.count";
    })?.tokenPath,
    "text.graphic.body",
  );
  const changed = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "changed";
  })!.input;
  assert.ok(
    fixtures.slots(preset, changed).some((slot) => {
      return slot.slotId === "labels.review";
    }),
  );
  assert.equal(
    fixtures.slots(preset, changed).some((slot) => {
      return slot.slotId === "labels.text";
    }),
    false,
  );
});

test("late evidence retains all shipped fixtures in Classic and curated data/body faces", () => {
  for (const fixture of stockContracts[preset].fixtures) {
    for (const font of ["arial", "figtreeStudio", "inter", "jetbrainsMono"]) {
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
    }
  }
});

test("late evidence strict numeric lexical inputs and missing late glyphs retain exact identities", () => {
  const input = stockContracts[preset].defaultInput;
  for (const invalid of [
    {},
    { ...input, values: ["1e2", "2", "A"] },
    { ...input, labels: { ...input.labels, column: "W".repeat(31) } },
  ]) {
    assert.throws(() => {
      return fixtures.slots(preset, invalid);
    });
  }
  const report = fixtures.report(preset, {
    ...input,
    values: ["1", "2", "界"],
  });
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "values.2.source" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
});
