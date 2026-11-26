/** Linked Parameter Rehearsal slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";

const preset = "linked-parameter-rehearsal";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map((slot) => {
    return slot.slotId;
  });
}

test("linked parameter rehearsal declares headers, source ruler, output rulers, and optional rule slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "contextLabel",
    "phaseLabels.baseline",
    "phaseLabels.trial",
    "phaseLabels.restored",
    "source.label",
    "source.min",
    "source.max",
    "source.unit",
    "source.value",
    "outputs.0.label",
    "outputs.0.min",
    "outputs.0.max",
    "outputs.0.unit",
    "outputs.0.value",
    "outputs.0.rule",
    "outputs.1.label",
    "outputs.1.min",
    "outputs.1.max",
    "outputs.1.unit",
    "outputs.1.value",
    "outputs.1.rule",
    "outputs.2.label",
    "outputs.2.min",
    "outputs.2.max",
    "outputs.2.unit",
    "outputs.2.value",
    "outputs.2.rule",
  ]);
  assert.ok(
    !_getSlotIds({ ...defaultInput, showRules: false }).some((slotId) => {
      return slotId.endsWith(".rule");
    }),
  );
});

test("linked parameter rehearsal certifies bounded dominating witnesses for animated numeric values", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const slots = fixtures.slots(preset, defaultInput, fixtures.theme());
  const sourceValue = slots.find((slot) => {
    return slot.slotId === "source.value";
  });
  assert.ok(sourceValue?.envelopeTexts);
  assert.ok(
    sourceValue.envelopeTexts.length >= 2 &&
      sourceValue.envelopeTexts.length <= 10,
  );
  assert.ok(sourceValue.envelopeTexts.includes("2"));
});

test("linked parameter rehearsal classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 24, 60, 84, 144, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(report.ok, false, `${fixture.id}/${font} must reject`);
      assert.ok(
        report.issues.some((issue) => {
          return issue.slotId === "source.min";
        }),
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, fixture.input, source, 60);
      });
    });
  });
});
