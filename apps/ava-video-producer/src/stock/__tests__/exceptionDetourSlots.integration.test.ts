/** Exception Detour slot inventory and shipped fixture outcomes. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";

const preset = "exception-detour";

test("exception detour declares all seven rule, path, exception, and case text slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "rule.label",
      "rule.outcome",
      "pathLabels.standard",
      "pathLabels.exception",
      "exception.condition",
      "exception.outcome",
      "caseLabel",
    ],
  );

  const aboveInput = stockContracts[preset].fixtures[3].input;
  const aboveSlots = fixtures.slots(preset, aboveInput, fixtures.theme());
  const byId = new Map(
    aboveSlots.map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  assert.equal(byId.get("exception.outcome")?.y, 164);
  assert.equal(byId.get("rule.outcome")?.y, 330);
});

test("exception detour classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 48, 84, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "dense") {
        assert.equal(report.ok, false);
        assert.ok(
          report.issues.every((issue) => {
            return issue.reason === "unsupported-sequence";
          }),
          `${font}:${JSON.stringify(report.issues)}`,
        );
        assert.throws(() => {
          return fixtures.render(preset, fixture.input, source, 150);
        });
        return;
      }
      assert.equal(
        report.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      [0, 48, 84, 150, 179].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, fixture.input, source, frame);
        });
      });
    });
  });
});
